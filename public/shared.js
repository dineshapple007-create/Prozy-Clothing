function esc(x){return String(x??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&#39;')}
async function api(action,args={}){
 let r=await fetch('/api/store',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...args,action})})
 let x=await r.json();if(!r.ok)throw Error(x.error||'Please try again');return x
}
