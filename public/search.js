let model;
async function engine(){
 const [ort,tokenizer]=await Promise.all([import('/reader/ort.mjs'),fetch('/reader/tokenizer.json').then(r=>r.json())]);
 ort.env.wasm.wasmPaths=location.origin+'/reader/';
 ort.env.wasm.numThreads=1;
 const session=await ort.InferenceSession.create('/reader/encoder.onnx',{executionProviders:['wasm']});
 const vocab=tokenizer.model.vocab;
 function tokenize(text){
   const tokens=[101];
   const clean=text.toLowerCase().normalize("NFD").replace(/\p{M}/gu,"");
   for (const word of clean.match(/[\p{L}\p{N}]+|[^\p{L}\p{N}\s]/gu)||[]){
     let start=0, ids=[];
     if(word.length>100){tokens.push(100);continue;}
     while(start<word.length){
       let end=word.length;
       for(;end>start;end--){
         const key=(start?"##":"")+word.slice(start,end);
         if(Object.hasOwn(vocab,key)){ ids.push(vocab[key]); break; }
       }
       if(end===start){ids=[100];break;}
       start=end;
     }
     tokens.push(...ids);
     if(tokens.length>=255)break;
   }
   return [...tokens.slice(0,255),102];
 }
 return async function encode(text){
   const tokens=tokenize(text);
   const shape=[1,tokens.length];
   const tensor=values=>new ort.Tensor('int64',BigInt64Array.from(values,BigInt),shape);
   const inputs={input_ids:tensor(tokens),attention_mask:tensor(tokens.map(()=>1)),token_type_ids:tensor(tokens.map(()=>0))};
   const result=(await session.run(inputs)).last_hidden_state;
   const data=result.data,vec=new Float32Array(384);
   for(let i=0;i<data.length;i++)vec[i%384]+=data[i];
   result.dispose();
   for(const input of Object.values(inputs))input.dispose();
   const len=Math.hypot(...vec)||1;
   return vec.map(x=>x/len);
 };
}
const terms=text=>text.toLowerCase().match(/[\p{L}\p{N}_]+/gu)||[];
function rank(parts,score){
 return parts.map((p,i)=>({i,value:score(p,i)})).sort((a,b)=>b.value-a.value);
}
export async function read(file,sample=false){
 const pdfjs=await import('/reader/pdf.mjs');
 pdfjs.GlobalWorkerOptions.workerSrc='/reader/pdf.worker.mjs';
 const pdf=await pdfjs.getDocument({data:await file.arrayBuffer(),isEvalSupported:false}).promise;
 const pages=pdf.numPages,parts=[];
 try{
   if(pages>1000)throw Error("Please select up to 1,000 pages.");
   for(let page=1;page<=pages;page++){
     const current=await pdf.getPage(page);
     const content=await current.getTextContent();
     const words=content.items.map(item=>item.str||"").join(" ").trim().split(/\s+/).filter(Boolean);
     for(let i=0;i<words.length;i+=128){
       const text=words.slice(i,i+160).join(" ").slice(0,6000);
       const counts=new Map(), tokens=terms(text);
       for(const token of tokens)counts.set(token,(counts.get(token)||0)+1);
       parts.push({page,text,counts,size:tokens.length});
       if(parts.length>8000)throw Error("Try a shorter document with fewer than 8,000 passages.");
       if(i+160>=words.length)break;
     }
     current.cleanup();
   }
 }finally{await pdf.destroy()}
 if(!parts.length)throw Error("No text found. Run OCR on scanned pages first.");
 return {parts,name:sample?"Campus handbook.pdf":file.name,pages,passages:parts.length,sample};
}
function sparse(parts,question){
 const mean=parts.reduce((n,p)=>n+p.size,0)/parts.length||1;
 const scores=parts.map(()=>0);
 for(const term of new Set(terms(question))){
   const hits=parts.reduce((n,p)=>n+Number(p.counts.has(term)),0);
   if(!hits)continue;
   const idf=Math.log1p((parts.length-hits+.5)/(hits+.5));
   parts.forEach((part,i)=>{
     const f=part.counts.get(term)||0;
     scores[i]+=idf*2.5*f/(f+1.5*(.25+.75*part.size/mean));
   });
 }
 return rank(parts,(_,i)=>scores[i]).filter(x=>x.value>0).slice(0,10);
}
export async function search(doc,question,mode,report){
 const parts=doc.parts;
 report("Preparing semantic search…");
 let embed;
 try{
  model??=engine();
  embed=await model;
 }catch{model=null;throw Error("The search model could not load. Refresh in a current browser and try again.")}
 for(let i=0;i<parts.length;i++){
   if(parts[i].vector)continue;
   report("Indexing passage "+(i+1)+" of "+parts.length+"…");
   parts[i].vector=await embed(parts[i].text);
   if(i%3===0)await new Promise(resolve=>setTimeout(resolve,0));
 }
 const start=performance.now();
 const q=await embed(question);
 const dense=rank(parts,p=>p.vector.reduce((sum,x,i)=>sum+x*q[i],0)).slice(0,10);
 const semanticMs=performance.now()-start;
 const modes=mode==="compare"?["hybrid","semantic"]:[mode];
 return modes.map(method=>{
   let hits=dense,ms=semanticMs;
   if(method==="hybrid"){
     const extra=performance.now();
     const score=new Map();
     for(const list of [dense,sparse(parts,question)])list.forEach(({i},j)=>score.set(i,(score.get(i)||0)+1/(61+j)));
     hits=Array.from(score,([i,value])=>({i,value})).sort((a,b)=>b.value-a.value);
     ms+=performance.now()-extra;
   }
   return {mode:method,search_ms:Math.round(ms*100)/100,sources:hits.slice(0,3).map(({i})=>({page:parts[i].page,text:parts[i].text})),answer:""};
 });
}
