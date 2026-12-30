import {get,put,list} from '@vercel/blob'
import {createHmac,timingSafeEqual,randomUUID} from 'node:crypto'
import initial from '../initial.json' with {type:'json'}
import pins from '../pins.json' with {type:'json'}
const opts={access:'private',useCache:false}
async function read(path){
 const r=await get(path,opts)
 return r?{data:await new Response(r.stream).json(),rev:r.blob.etag}:null
}
function write(path,data,rev){
 return put(path,JSON.stringify(data),{access:'private',contentType:'application/json',addRandomSuffix:false,...(rev?{allowOverwrite:true,ifMatch:rev}:{})})
}
const valid=(ok,message='Invalid details')=>{if(!ok)throw Object.assign(Error(message),{safe:true})}
const uuid=x=>typeof x==='string'&&/^[a-f0-9-]{36}$/.test(x)
const statuses=['Received','Accepted','Packed','Dispatched','Delivered','Cancelled']
export default async function handler(req,res){
 res.setHeader('Cache-Control','private, no-store')
 res.setHeader('X-Content-Type-Options','nosniff')
 const secret=process.env.ADMIN_PASSWORD
 try{
 if(!secret||secret.length<16||!process.env.BLOB_READ_WRITE_TOKEN)return res.status(503).json({error:'Connect private Vercel Blob and set ADMIN_PASSWORD (16+ characters).'})
 if(req.method==='GET'&&/^[a-f0-9-]{36}\.(png|jpg|webp)$/.test(req.query.image)){
 let r=await get('media/'+req.query.image,opts)
 if(!r)return res.status(404).end()
 res.setHeader('Cache-Control','public,max-age=31536000,immutable')
 res.setHeader('Content-Type',r.blob.contentType)
 return res.end(Buffer.from(await new Response(r.stream).arrayBuffer()))
 }
 valid(req.method==='POST'&&req.headers['content-type']==='application/json'&&req.headers.origin==='https://'+req.headers.host,'Access denied')
 const b=req.body,act=b.action
 const sign=x=>createHmac('sha256',secret).update(x).digest()
 const cookie=x=>res.setHeader('Set-Cookie','__Host-shop='+x+'; Secure; HttpOnly; SameSite=Strict; Path=/; Max-Age='+(x?21600:0))
 const [time,sig]=(req.cookies?.['__Host-shop']||'').split('.')
 const auth=Number(time)>Date.now()&&sig===sign('session'+time).toString('hex')
 if(act==='login'){
 if(!auth){
 if(typeof b.password!=='string'||!timingSafeEqual(sign('login'+b.password),sign('login'+secret)))return res.status(401).json({error:'Check your password.'})
 let t=Date.now()+21600000;cookie(t+'.'+sign('session'+t).toString('hex'))
 }
 return res.json({ok:true})
 }
 if(act==='logout'){cookie('');return res.json({ok:true})}
 if(!auth&&!['shop','order'].includes(act))return res.status(401).json({error:'Sign in again.'})
 if(act==='upload'){
 let m=/^data:image\/(png|jpeg|webp);base64,([A-Za-z0-9+/=]+)$/.exec(b.image)
 valid(m&&m[2].length<4000000,'Use PNG, JPEG or WebP below 3 MB.')
 let name=randomUUID()+'.'+(m[1]==='jpeg'?'jpg':m[1])
 await put('media/'+name,Buffer.from(m[2],'base64'),{access:'private',contentType:'image/'+m[1],addRandomSuffix:false})
 return res.json({url:'/api/store?image='+name})
 }
 if(act==='orders'){
 let cursor,rows=[]
 do{let page=await list({prefix:'orders/',cursor,limit:500});cursor=page.cursor;rows.push(...page.blobs)}while(cursor)
 let out=[]
 for(let i=0;i<rows.length;i+=12)out.push(...await Promise.all(rows.slice(i,i+12).map(async x=>(await read(x.pathname)).data)))
 return res.json(out.sort((a,b)=>b.date-a.date))
 }
 if(act==='status'){
 valid(uuid(b.id)&&statuses.includes(b.status))
 const path='orders/'+b.id+'.json',o=await read(path)
 valid(o&&o.data.status===b.previous,'Order changed. Refresh orders.')
 valid(b.status!=='Dispatched'||b.tracking?.trim(),'Enter courier tracking details.')
 valid(b.fee===null||Number.isInteger(b.fee)&&b.fee>=0)
 await write(path,{...o.data,status:b.status,tracking:String(b.tracking||'').slice(0,500),fee:b.fee},o.rev)
 return res.json({ok:true})
 }
 let {data,rev}=await read('shop.json')||{data:initial,rev:''}
 if(act==='shop')return res.json({data,rev})
 if(act==='publish'){
 valid(b.rev===rev,'Another editor published first. Reload to see changes.')
 let s=b.data
 valid(s.products.some(p=>p.live)&&s.slides.length&&s.slides.every(x=>s.products[x.product]?.live),'Keep one active tee and slide. Link each slide to an active tee.')
 valid(s.products.every(p=>p.name.trim()&&p.photos.length&&Number.isInteger(p.price)&&p.price>0&&p.sizes.match(/^[A-Za-z0-9 ,.-]+$/)&&p.sizes.split(',').every(x=>x.trim())),'Check product names, photos, prices and comma-separated sizes.')
 valid(/^\d{10,15}$/.test(s.phone)&&s.brand.trim(),'Use a brand name and international phone digits.')
 let result=await write('shop.json',s,rev)
 return res.json({rev:result.etag})
 }
 valid(act==='order'&&uuid(b.ref))
 let {details:v,items}=b,path='orders/'+b.ref+'.json'
 valid(Array.isArray(items)&&items.length&&items.length<=100&&JSON.stringify(v).length<1800)
 valid([v.customer,v.address,v.city].every(x=>typeof x==='string'&&x.trim())&&/^[6-9]\d{9}$/.test(v.phone)&&/^\d{6}$/.test(v.pin)&&pins[v.pin])
 let fingerprint=sign(JSON.stringify([v,items])).toString('hex'),existing=await read(path)
 if(existing){valid(existing.data.fingerprint===fingerprint,'Order already recorded. Contact support.');return res.json({id:b.ref})}
 valid(b.rev===rev,'Catalogue changed. Refresh before ordering.')
 let lines=items.map(({i,q,size})=>{
 let p=data.products[i]
 valid(Number.isInteger(i)&&p?.live&&p.sizes.split(',').map(x=>x.trim()).includes(size)&&Number.isInteger(q)&&q>0&&q<=99)
 return {name:p.name,size,q,price:p.price}
 })
 await write(path,{id:b.ref,fingerprint,date:Date.now(),details:v,region:pins[v.pin],lines,total:lines.reduce((n,x)=>n+x.price*x.q,0),status:'Received',tracking:'',fee:null})
 return res.json({id:b.ref})
 }catch(e){res.status(e.safe?400:503).json({error:e.safe?e.message:'Could not save or load. Check storage and refresh.'})}
}
