// Standalone local preview using only Node's standard library.
import {createServer} from "node:http";
import {randomBytes} from "node:crypto";
import {readFile,access} from "node:fs/promises";
import {resolve,extname,sep} from "node:path";
import {handle} from "../api/folio.js";
try{await access("public/reader/pdf.mjs");await access("public/reader/encoder.onnx")}
catch{await import("./assets.mjs")}
const secret=randomBytes(32).toString("hex");
const port=Number(process.env.PORT||3000);
const root=resolve("public");
const types={".html":"text/html; charset=utf-8",".css":"text/css",".js":"text/javascript",".mjs":"text/javascript",".svg":"image/svg+xml",".wasm":"application/wasm",".json":"application/json",".pdf":"application/pdf"};
const base="http://localhost:"+port;
const server=createServer(async(req,res)=>{
 try{
   if(req.headers.host!==new URL(base).host&&req.headers.host!=="127.0.0.1:"+port){res.writeHead(403);res.end();return}
   const path=new URL(req.url,base).pathname;
   if(path==="/api/folio"){
      if(req.method!=="POST"){res.writeHead(405);res.end();return}
      const chunks=[];let bytes=0;
      for await(const c of req){bytes+=c.length;if(bytes>80000){res.writeHead(413);res.end();return}chunks.push(c)}
      const response=await handle(new Request(base+path,{method:"POST",headers:req.headers,body:Buffer.concat(chunks)}),secret);
      res.writeHead(response.status,Object.fromEntries(response.headers));res.end(await response.text());return;
   }
   const file=resolve(root,"."+(path==="/" ? "/index.html":decodeURIComponent(path)));
   if(!file.startsWith(root+sep))throw Error();
   const bytes=await readFile(file);
   res.writeHead(200,{"Content-Type":types[extname(file)]||"application/octet-stream"});
   res.end(bytes);
 }catch{res.writeHead(404);res.end("Not found.")}
});
server.listen(port,"127.0.0.1",()=>console.log("Folio preview at "+base+"   (Ctrl+C to stop)"));
