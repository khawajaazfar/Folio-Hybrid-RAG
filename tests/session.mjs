import api,{handle} from "../api/folio.js";
import assert from "node:assert/strict";
import {randomBytes} from "node:crypto";
const secret=randomBytes(32).toString("hex");
const fake="gsk_"+randomBytes(24).toString("hex");
const mock=async(url,options)=>{
 assert.equal(options.headers.Authorization,"Bearer "+fake);
 if(url.endsWith("/models"))return Response.json({data:[]});
 assert.ok(url.endsWith("/chat/completions"));
 assert.match(JSON.parse(options.body).messages[1].content,/ocean/);
 return Response.json({choices:[{message:{content:"It is an ocean [1]."}}]});
};
const send=(body,cookie="",key=secret,service=mock)=>handle(new Request("https://example.com/api/folio",{
  method:"POST",headers:{"X-Folio":"local","Content-Type":"application/json",Cookie:cookie},body:JSON.stringify(body)
}),key,service);
assert.equal(typeof api.fetch,"function");
const status={action:"status"};
assert.deepEqual(await (await send(status)).json(),{ready:false});
const connect={action:"connect",key:fake};
assert.equal((await send(connect,"","")).status,503);
assert.equal((await send(connect,"",secret,async()=>new Response("",{status:401}))).status,401);
const session=(await send(connect)).headers.get("set-cookie");
assert.ok(!session.includes(fake));
assert.match(session,/HttpOnly; Secure; SameSite=Strict/);
const cookie=session.split(";")[0];
assert.deepEqual(await (await send(status,cookie)).json(),{ready:true});
assert.deepEqual(await (await send(status,cookie+"x")).json(),{ready:false});
assert.deepEqual(await (await send(status,cookie,randomBytes(32).toString("hex"))).json(),{ready:false});
const req={action:"answer",question:"What is it?",sources:[{page:3,text:"an ocean"}],model:"openai/gpt-oss-20b"};
assert.equal((await send(req)).status,401);
assert.equal((await (await send(req,cookie)).json()).answer,"It is an ocean [1].");
assert.match((await send({action:"remove"},cookie)).headers.get("set-cookie"),/Max-Age=0/);
console.log("Passed simulated Groq connection, cookie, isolation, answer and removal checks.");
