import {mkdir,readFile,writeFile,access} from 'node:fs/promises';
import {createHash} from 'node:crypto';
const directory='public/reader/';
await mkdir(directory,{recursive:true});
const cdn='https://cdn.jsdelivr.net/npm/';
const sources={
 'pdf.mjs':cdn+'pdfjs-dist@5.4.624/build/pdf.min.mjs',
 'pdf.worker.mjs':cdn+'pdfjs-dist@5.4.624/build/pdf.worker.min.mjs',
 'ort.mjs':cdn+'onnxruntime-web@1.21.0/dist/ort.wasm.min.mjs',
 'ort-wasm-simd-threaded.mjs':cdn+'onnxruntime-web@1.21.0/dist/ort-wasm-simd-threaded.mjs',
 'ort-wasm-simd-threaded.wasm':cdn+'onnxruntime-web@1.21.0/dist/ort-wasm-simd-threaded.wasm',
 'encoder.onnx':'https://huggingface.co/sentence-transformers/all-MiniLM-L6-v2/resolve/main/onnx/model_quint8_avx2.onnx',
 'tokenizer.json':'https://huggingface.co/sentence-transformers/all-MiniLM-L6-v2/resolve/main/tokenizer.json'
};
const hashes=JSON.parse(await readFile('scripts/checksums.json','utf8').catch(()=>'{}'));
const observed={};
await Promise.all(Object.entries(sources).map(async ([file,url])=>{
 let bytes=await readFile(directory+file).catch(()=>null);
 if(!bytes){
  const response=await fetch(url,{signal:AbortSignal.timeout(120000)});
  if(!response.ok)throw Error(file+' '+response.status);
  bytes=Buffer.from(await response.arrayBuffer());
 }
 const hash=createHash('sha256').update(bytes).digest('hex');
 if(hashes[file]!==hash && process.argv[2]!=='--record')throw Error(file+' integrity check failed');
 observed[file]=hash;
 console.log(file,bytes.length,hash);
 await writeFile(directory+file,bytes);
}));
if(process.argv[2]==='--record')await writeFile('scripts/checksums.json',JSON.stringify(observed,null,2));
