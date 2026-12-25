export default {async fetch(req,env,ctx){
const u=new URL(req.url)
if(u.pathname!='/v1/gpa'||req.method!=='GET')return new Response('Not found',{status:404})
const key=new Request(u.origin+'/v1/gpa')
const hit=await caches.default.match(key)
if(hit)return hit
const rows=await env.DB.prepare('SELECT code,avg,ref,history FROM gpa_v1 ORDER BY code').raw()
const res=Response.json({source:'myNTUST (myntust.com)',url:'https://myntust.com/',date:'2026-12-25',rows},{headers:{'Cache-Control':'public, max-age=3600','X-Content-Type-Options':'nosniff'}})
ctx.waitUntil(caches.default.put(key,res.clone()))
return res
}}
