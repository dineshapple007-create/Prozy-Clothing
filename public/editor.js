async function login(){
 if(window!==parent)return
 const l=document.createElement('dialog')
 l.innerHTML='<form><div class=row><h2>Store login</h2><button type=button onclick="this.closest(\'dialog\').close()">×</button></div><label>Password<input autofocus type=password autocomplete=current-password required></label><p></p><button class=cta>Sign in</button></form>'
 document.body.append(l);l.onclose=()=>l.remove();l.showModal()
 l.querySelector('form').onsubmit=async e=>{
 e.preventDefault()
 try{await api('login',{password:l.querySelector('input').value});await studio();l.close()}catch(err){l.querySelector('p').textContent=err.message}
 }
}
async function studio(){
 let {data:c,rev}=await api('shop'),orders=[],page='Overview',idx=-1,dirty=false,ready=false,loading=false
 const tabs=['Overview','Orders','Products','Hero slides','Appearance','Store copy','Preview']
 const $=s=>document.querySelector(s),money=n=>'₹'+n.toLocaleString('en-IN')
 document.title='Prozy · Studio'
 document.body.className=''
 document.body.innerHTML=`<style>
 body{background:#f5f6f3;color:#141714;cursor:auto;font:15px Arial}#desk{max-width:1140px;margin:auto;padding:24px 4% 90px}#bar,#tabs,.flex{display:flex;align-items:center;gap:12px;flex-wrap:wrap}#bar{background:#151714;color:white;padding:16px 4%}#bar b{font-size:22px;letter-spacing:-1px;margin-right:auto}#bar button{padding:11px}#tabs{border-bottom:1px solid #ddd;margin-bottom:32px;gap:5px}#tabs button{padding:14px 11px}#tabs .current{box-shadow:inset 0 -3px;font-weight:bold}#view h2{margin-bottom:24px}#view h3{margin:16px 0}.box{background:white;padding:20px;border:1px solid #e2e5df;border-radius:10px;margin:10px 0;overflow-wrap:anywhere}.boxes{display:grid;grid-template-columns:repeat(auto-fit,minmax(190px,1fr));gap:14px}.box strong{display:block;font-size:30px;margin-top:10px}#desk .action,#publish{background:#ddff41;color:black;font-weight:bold;border-radius:6px;padding:12px 18px}#desk .sub{padding:10px 14px;border:1px solid #ccc;border-radius:6px;background:white}#view img{width:78px;height:78px;object-fit:contain}#view label{display:block;font-weight:bold;margin:14px 0}#view input,#view textarea,#view select{display:block;border-radius:5px;border:1px solid #ccc;width:100%;margin:8px 0;padding:11px;font:16px Arial}#view textarea{min-height:110px}#view input[type=color]{height:50px;padding:4px}#view input[type=checkbox]{display:inline;width:auto}#view iframe{background:white;width:100%;height:75vh;border:1px solid #ccc}#note{font-size:13px}#view .push{margin-left:auto}#view p{white-space:pre-line}#view summary{line-height:1.6}#view small{letter-spacing:.5px}
 </style><div id=bar><b>PROZY / Studio</b><span id=note></span><button id=exit>Sign out</button><button id=publish>Publish</button></div><div id=desk><div id=tabs></div><div id=view></div></div>`
 let view=$('#view'),notice=t=>$('#note').textContent=t
 function mark(){dirty=true;notice('Unpublished edits')}
 window.onbeforeunload=e=>{if(dirty){e.preventDefault();e.returnValue=true}}
 $('#exit').onclick=async()=>{if(!dirty||confirm('Discard unpublished edits?')){await api('logout');dirty=false;location.replace('/')}}
 $('#publish').onclick=async e=>{
 let button=e.target;button.disabled=true
 try{const snapshot=JSON.stringify(c);rev=(await api('publish',{data:c,rev})).rev;dirty=snapshot!==JSON.stringify(c);notice(dirty?'Newer edits pending':'Published ✓')}catch(err){alert(err.message)}finally{button.disabled=false}
 }
 const button=(text,act,cls='sub')=>'<button class="'+cls+'" data-act="'+act+'">'+text+'</button>'
 let target=c
 function field(k,title,type='text'){
 let v=target[k],attr=' data-key="'+k+'"'
 return '<label>'+title+(type==='area'?'<textarea'+attr+'>'+esc(v)+'</textarea>':Array.isArray(type)?'<select'+attr+'>'+type.map(([value,label])=>'<option value="'+esc(value)+'" '+(v==value?'selected':'')+'>'+esc(label)+'</option>').join('')+'</select>':'<input type="'+type+'"'+attr+' value="'+esc(v)+'" '+(type==='checkbox'&&v?'checked':'')+'>')+'</label>'
 }
 view.oninput=e=>{let k=e.target.dataset.key;if(!k)return;target[k]=e.target.type==='checkbox'?e.target.checked:e.target.type==='number'||k==='product'?Number(e.target.value):e.target.value;mark()}
 function media(k){
 let arr=k==='photos'?target.photos:target[k]?[target[k]]:[]
 return '<div class=flex>'+arr.map((x,i)=>'<div><img src="'+esc(x)+'"><br>'+button('Remove','remove:'+k+':'+i)+(i?button('Make cover','cover:'+i):'')+'</div>').join('')+'</div><label>Upload '+(k==='photos'?'photos ('+arr.length+' added)':k)+' · JPG, PNG, WebP under 3 MB<input type=file accept="image/png,image/jpeg,image/webp" data-file="'+k+'" '+(k==='photos'?'multiple':'')+'></label>'
 }
 view.onchange=async e=>{
 let k=e.target.dataset.file,t=target;if(!k)return
 try{for(let f of e.target.files){if(f.size>=3000000)throw Error('Choose files under 3 MB.')
 notice('Uploading…');let image=await new Promise((resolve,reject)=>{let r=new FileReader();r.onload=()=>resolve(r.result);r.onerror=reject;r.readAsDataURL(f)})
 let {url}=await api('upload',{image});if(k==='photos')t.photos.push(url);else t[k]=url;mark()}}
 catch(err){alert(err.message);notice('Upload interrupted')}render()
 }
 const states=['Received','Accepted','Packed','Dispatched','Delivered','Cancelled']
 function order(o,i){
 const v=o.details
 return '<details class=box><summary>'+esc(o.status)+' · '+money(o.total)+' · '+esc(v.customer)+' · '+new Date(o.date).toLocaleString('en-IN')+'</summary><p>'+esc([o.id,v.phone,v.email,v.address,v.city,o.region,v.pin].filter(Boolean).join('\n'))+'</p>'+o.lines.map(x=>'<b>'+esc(x.name)+' · '+esc(x.size)+' × '+x.q+' · '+money(x.price*x.q)+'</b><br>').join('')+'<label>Delivery charge (₹)<input type=number min=0 value="'+(o.fee??'')+'"></label><select>'+states.map(s=>'<option '+(o.status===s?'selected':'')+'>'+s+'</option>').join('')+'</select><input aria-label="Tracking details" placeholder="Courier tracking link or number" value="'+esc(o.tracking)+'">'+button('Save status','status:'+i,'action')+'</details>'
 }
 async function refresh(){
 if(loading)return;loading=true
 try{let next=await api('orders');if(ready&&next.length>orders.length)notice('New order · open Orders')
 orders=next;ready=true;if((page==='Overview'||page==='Orders')&&!view.querySelector('details[open]'))render()}
 catch(err){notice(err.message)}finally{loading=false}
 }
 function render(){
 $('#tabs').innerHTML=tabs.map(x=>button(x+(x==='Orders'?' ('+orders.filter(o=>o.status==='Received').length+')':''),'tab:'+x,page===x?'current':'')).join('')
 let html='<h2>'+page+'</h2>';target=c
 if(page==='Overview'||page==='Orders'){
 let delivered=orders.filter(o=>o.status==='Delivered')
 if(page==='Overview')html+='<div class=boxes>'+[['Delivered sales',money(delivered.reduce((n,o)=>n+o.total,0))],['Orders',orders.length],['Waiting for review',orders.filter(o=>o.status==='Received').length],['Live tees',c.products.filter(p=>p.live).length]].map(([k,v])=>'<div class=box>'+k+'<strong>'+v+'</strong></div>').join('')+'</div><h3>Latest COD orders</h3>'
 html+=button('Refresh','refresh')+(orders.length?orders.slice(0,page==='Overview'?5:orders.length).map(order).join(''):'<p>'+(ready?'No orders yet.':'Loading orders…')+'</p>')
 }else if(page==='Products'||page==='Hero slides'){
 let prod=page==='Products',arr=prod?c.products:c.slides
 if(idx<0)html+=button(prod?'Add product':'Add slide','new','action')+arr.map((x,i)=>'<div class="box flex"><img src="'+esc(prod?x.photos[0]:x.photo||c.products[x.product].photos[0])+'"><b>'+esc(prod?x.name:x.title||c.products[x.product].name)+'</b><span>'+(prod?money(x.price)+(x.live?' · Active':' · Archived'):'Slide '+(i+1))+'</span><span class=push></span>'+(!prod&&i?button('Move up','up:'+i):'')+button('Edit','edit:'+i)+'</div>').join('')
 else{
 target=arr[idx]
 html+=button('← Back to list','edit:-1')+'<div class=box>'+(prod?field('name','Tee name')+field('description','Description','area')+field('price','Price in rupees','number')+field('sizes','Sizes, separated by commas')+field('live','Available for sale ','checkbox')+media('photos'):field('title','Headline (blank uses product name)')+field('product','Shop button links to',c.products.map((x,i)=>[i,x.name]))+media('photo')+button('Delete slide','delete'))+'</div>'+button('Done','edit:-1','action')
 }
 }else if(page==='Appearance'){
 html+='<div class=box>'+media('logo')+field('font','Typeface',['Arial','Georgia','Verdana','Courier New'].map(x=>[x,x]))+'<div class=boxes>'+['background','ink','accent','banner'].map(k=>field(k,k.toUpperCase(),'color')).join('')+'</div>'+field('motion','Transition',['Slide','Fade','None'].map(x=>[x,x]))+field('seconds','Auto-advance seconds (0 off, minimum 3)','number')+'</div>'
 }else if(page==='Store copy'){
 html+='<div class=box>'+Object.entries({brand:'Store name',phone:'WhatsApp with country code',drop:'Collection',category:'Hero label',cta:'Shop button',title:'Grid title',badge:'Product badge',ticker:'Ticker · separate with |',guide:'Size guide',shipping:'Shipping',exchange:'Exchange policy',cancel:'Cancellation policy'}).map(([k,v])=>field(k,v,['shipping','exchange','cancel','guide'].includes(k)?'area':'text')).join('')+'</div>'
 }else{window.prozyDraft={data:c,rev};html+=button('Phone / desktop','width')+'<p>Homepage draft · Publish to update the live shop.</p><iframe title="Draft homepage" src="/?preview"></iframe>'}
 view.innerHTML=html
 }
 $('#desk').onclick=async e=>{
 let a=e.target.dataset.act;if(!a)return
 let [cmd,n,j]=a.split(':'),i=Number(n),prod=page==='Products'
 if(cmd==='tab'){page=n;idx=-1;if(page==='Orders')refresh()}
 else if(cmd==='refresh')return refresh()
 else if(cmd==='width'){let f=view.querySelector('iframe');f.style.maxWidth=f.style.maxWidth?'':'390px';return}
 else if(cmd==='edit')idx=i
 else if(cmd==='status'){
 let el=e.target.closest('details'),o=orders[i],fee=el.querySelector('input').value
 try{await api('status',{id:o.id,previous:o.status,status:el.querySelector('select').value,fee:fee===''?null:Number(fee),tracking:el.querySelectorAll('input')[1].value});el.open=false;await refresh();notice('Order updated')}catch(err){alert(err.message)}return
 }else{
 if(cmd==='new')idx=prod?c.products.push({name:'New tee',description:'',photos:[],sizes:'S,M,L,XL,XXL',price:499,live:false})-1:c.slides.push({title:'',product:c.products.findIndex(x=>x.live),photo:''})-1
 if(cmd==='up')[c.slides[i-1],c.slides[i]]=[c.slides[i],c.slides[i-1]]
 if(cmd==='delete'){c.slides.splice(idx,1);idx=-1}
 if(cmd==='remove'){if(n==='photos')target.photos.splice(+j,1);else target[n]=''}
 if(cmd==='cover')target.photos.unshift(target.photos.splice(i,1)[0])
 mark()
 }
 render()
 }
 render();refresh();setInterval(()=>{if(!document.hidden&&(page==='Overview'||page==='Orders'))refresh()},60000)
}
