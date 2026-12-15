import {read,search} from "./search.js";
const $ = s => document.querySelector(s);
const all = s => document.querySelectorAll(s);
const paths = {send:"M3 3l19 9-19 9 4-9z M7 12h15",
  plus:"M12 5v14M5 12h14", close:"M6 6l12 12M18 6 6 18",
  arrow:"M12 20V4M5 11l7-7 7 7",corner:"M5 18 18 5M6 5h12v12",
  file:"M5 2h9l5 5v15H5z M14 2v6h5M8 12h8M8 16h6",
  lock:"M5 10h14v11H5z M8 10V7a4 4 0 0 1 8 0v3M12 14v3",
  help:"M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M9 9a3 3 0 1 1 4 2.83Q12 12 12 14M12 17v.1",
  panel:"M3 4h18v16H3z M9 4v16",
  layers:"M2 7l10-5 10 5-10 5zM2 12l10 5 10-5M2 17l10 5 10-5",
  waves:"M3 10v4M7 6v12M12 2v20M17 6v12M21 10v4",
  compare:"M3 5h7v14H3zM14 5h7v14h-7z",
  download:"M12 2v13M7 10l5 5 5-5M3 16v5h18v-5",
  chat:"M4 4h16v13H9l-5 4z"
};
function icon(node, key, size=17) {
  const svg = document.createElementNS("http://www.w3.org/2000/svg","svg");
  const line = document.createElementNS(svg.namespaceURI,"path");
  line.setAttribute("d",paths[key]);
  for (const [k,v] of Object.entries({viewBox:"0 0 24 24",width:size,height:size,fill:"none",
    stroke:"currentColor","stroke-width":1.8,"stroke-linecap":"round","stroke-linejoin":"round","aria-hidden":"true"}))
    svg.setAttribute(k,v);
  svg.append(line);
  node.append(svg);
}
all("[data-icon]").forEach(el=>icon(el,el.dataset.icon,el.id==="send"?23:17));

let mode="hybrid", doc=null, busy=false, current=null, recent=[];
const question=$("#question");
const format = ms => ms >= 1000 ? (ms/1000).toFixed(2)+" s" : Number(ms.toFixed(2))+" ms";
function add(parent, tag, value, cls=""){
  const node=document.createElement(tag);
  node.textContent=value;
  node.className=cls;
  parent.append(node);
  return node;
}
async function request(url,payload) {
  const options=payload===undefined ? {} : {method:"POST",headers:{"X-Folio":"local","Content-Type":"application/json"},
    body:payload instanceof File ? payload : JSON.stringify(payload)};
  const response=await fetch(url,options);
  const value=await response.json();
  if(!response.ok) throw Error(value.error||"Request failed. Refresh the page.");
  return value;
}
function updateSend(){ $("#send").disabled=busy||!doc||!question.value.trim(); }
function message(text="",error=false) {
  $("#message").textContent=text;
  $("#message").classList.toggle("error",error);
}
async function run(label,job){
  if(busy)return;
  busy=true;
  message(label);
  document.querySelectorAll("button:not(#close),textarea").forEach(el=>el.disabled=true);
  try{await job();message();}
  catch(e){message(e.message==="Failed to fetch"?"Connection lost. Check that Folio is running.":e.message,true);}
  finally{
    busy=false;
    document.querySelectorAll("button,textarea").forEach(el=>el.disabled=false);
    updateSend();
  }
}
function select(value){
  mode=value;
  all("[data-mode]").forEach(btn=>btn.setAttribute("aria-pressed",String(btn.dataset.mode===mode)));
}
function historyList(){
  const list=$("#log");
  list.replaceChildren();
  if(!recent.length)add(list,"p","Your questions will appear here.");
  for(const entry of recent){
    const btn=add(list,"button","");
    icon(btn,"chat",15);
    add(btn,"span",entry.question);
    btn.title=entry.question;
    btn.onclick=()=>{if(!busy){message();question.value="";show(entry);updateSend();}};
  }
}
function reset(info){
  doc=info;
  current=null;
  recent=[];
  historyList();
  $("#active").hidden=!doc;
  $("#sample").hidden=!!doc;
  $("#filename").textContent=doc?.name||"";
  $("#filename").title=doc?.name||"";
  $("#meta").textContent=doc?doc.pages+" page"+(doc.pages===1?"":"s")+" · "+doc.passages+" passage"+(doc.passages===1?"":"s"):"";
  $("#preview").hidden=!doc?.sample;
  $("#ideas").hidden=!doc?.sample;
  $("#intro").hidden=false;
  $("#hint").textContent=doc?"Find answers and check the pages they came from.":"Upload a text-based PDF or load the sample handbook.";
  $("#desk").className="";
  $("#results").hidden=true;
  $("#columns").replaceChildren();
  $("#asked").textContent="";
  $("#query").hidden=!doc;
  question.value="";
  updateSend();
}
function show(entry){
  current=entry;
  select(entry.mode);
  $("#intro").hidden=true;
  $("#ideas").hidden=true;
  $("#results").hidden=false;
  $("#desk").className=entry.mode==="compare"?"reading wide":"reading";
  $("#asked").textContent=entry.question;
  const columns=$("#columns");
  columns.replaceChildren();
  for(const result of entry.results){
    const card=add(columns,"article","");
    add(card,"h4",result.mode==="hybrid"?"Hybrid":"Semantic");
    const total=result.total_ms?" · "+format(result.total_ms)+" total":"";
    add(card,"small","Search "+format(result.search_ms)+total+(result.answer?" · "+entry.model:""));
    if(result.answer)add(card,"p",result.answer);
    if(result.note)add(card,"p",result.note,"notice");
    add(card,"h2","Source passages");
    result.sources.forEach((s,i)=>{
      const detail=add(card,"details","");
      detail.open=i===0;
      add(detail,"summary","["+ (i+1) +"]  Page "+s.page);
      add(detail,"p",s.text);
    });
  }
}
let ready=false;
const api=(action,body={})=>request("/api/folio",{action,...body});
function status(available,enable=available){
  ready=available;
  $("#credentials").hidden=ready;
  $("#linked").hidden=!ready;
  $("#generate").disabled=!ready;
  $("#generate").checked=ready&&enable;
  $("#status span").textContent=ready?(enable?"Groq connected":"Search only"):"Connect Groq";
  $("#status").classList.toggle("online",ready&&enable);
}
function ask(){
  const text=question.value.trim();
  if(!text||!doc||busy)return;
  const model=$("#model").value;
  run("Searching…",async()=>{
    const results=await search(doc,text,mode,message);
    if(ready&&$("#generate").checked){
      message("Generating cited answers with Groq…");
      const done=new Map();
      for(const result of results){
        const start=performance.now(), fingerprint=JSON.stringify(result.sources);
        try{
          if(done.has(fingerprint)){
            result.answer=done.get(fingerprint).answer;
            result.note="Both methods retrieved identical passages. Reused the same Groq answer.";
            result.total_ms=null;
          }else{
            result.answer=(await api("answer",{model,question:text,sources:result.sources})).answer;
            result.total_ms=result.search_ms+performance.now()-start;
            done.set(fingerprint,result);
          }
        }catch(error){result.note=error.message;}
      }
    }else{
      results[0].note=ready?"Search only. Enable Groq in settings to generate answers.":"Connect Groq above for generated answers. You can read the matched passages below.";
    }
    const entry={document:doc.name,question:text,mode,model,results};
    recent.unshift(entry);
    recent=recent.slice(0,12);
    historyList();
    question.value="";
    show(entry);
  });
}
async function sample(){
  const response=await fetch("/sample.pdf");
  if(!response.ok)throw Error("Could not load the sample. Choose your own PDF.");
  reset(await read(await response.blob(),true));
}
$("#file").onchange=e=>{
  const file=e.target.files[0];
  if(!file)return;
  e.target.value="";
  if(file.size>32*1024*1024)return message("Choose a PDF of 32 MB or less.",true);
  run("Reading your PDF…",async()=>{reset(await read(file))});
};
$("#sample").onclick=()=>run("Opening sample…",sample);
$("#clear").onclick=()=>{message();reset(null);};
$("#status").onclick=$("#help").onclick=()=>{
  $("#feedback").textContent="";
  $("dialog").showModal();
};
$("#close").onclick=$("#done").onclick=()=>$("dialog").close();
$("dialog").onclose=()=>{$("#key").value=""};
$("#generate").onchange=e=>status(ready,e.target.checked);
async function change(action){
 const btn=action==="connect"?$("#connect"):$("#remove");
 btn.disabled=true;
 $("#feedback").textContent=action==="connect"?"Verifying with Groq…":"Removing key…";
 try{
   const body=action==="connect"?{key:$("#key").value.trim()}:{};
   $("#key").value="";
   status((await api(action,body)).ready);
   $("#feedback").textContent="";
 }catch(error){$("#feedback").textContent=error.message;}
 finally{btn.disabled=false;}
}
$("#credentials").onsubmit=e=>{e.preventDefault();change("connect")};
$("#remove").onclick=()=>change("remove");
async function boot(){
  reset(null);
  const state=api("status").catch(()=>({ready:false}));
  await run("Opening sample…",sample);
  status((await state).ready);
}

$("#query").onsubmit=e=>{e.preventDefault();ask();};
question.oninput=updateSend;
question.onkeydown=e=>{if(e.key==="Enter"&&!e.shiftKey&&!e.isComposing){e.preventDefault();ask();}};
all("[data-mode]").forEach(btn=>btn.onclick=()=>select(btn.dataset.mode));
all("#ideas button").forEach(btn=>btn.onclick=()=>{question.value=btn.textContent;ask();});
$("#upload").onclick=()=>$("#file").click();
$("#save").onclick=()=>{
  if(!current)return;
  const link=document.createElement("a");
  link.href=URL.createObjectURL(new Blob([JSON.stringify(current,null,2)],{type:"application/json"}));
  link.download="folio-"+current.mode+".json";
  link.click();
  setTimeout(()=>URL.revokeObjectURL(link.href),1000);
};

boot();
