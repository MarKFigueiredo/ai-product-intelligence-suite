"use strict";
const $=id=>document.getElementById(id);
const el=(tag,text)=>{const a=document.createElement(tag);if(text!==undefined)a.textContent=text;return a};
let report,tasks,index,start,imported=null;
function render(){
 const task=tasks[index],root=$("task");root.hidden=false;root.replaceChildren();
 root.append(el("h2","Case "+(index+1)+" of "+tasks.length),el("p",task.arm==="manual"?"Manual extraction · no suggestions":(task.arm==="llm_assisted"?"LLM-assisted extraction · independently check, edit or remove imported suggestions":"Rule-assisted extraction · edit or remove suggestions")));
 root.append(el("h3","Source"),el("p",task.source[0].text));
 const rows=el("div"),controls=[];
 function add(c={claim:"",quote:""}){
  if(controls.length>=20)return;
  const row=el("section");row.className="card";
  const claim=el("textarea"),quote=el("textarea");claim.value=c.claim;quote.value=c.quote;claim.maxLength=quote.maxLength=2000;claim.rows=2;quote.rows=2;
  if(c.paragraph&&c.paragraph!=="P1")row.append(el("p","Imported citation points to "+c.paragraph+"; verify against P1 before retaining."));
  for(const [name,input] of [["Obligation",claim],["Exact source passage",quote]]){const l=el("label",name);l.append(el("div"),input);row.append(l,el("div"))}
  const del=el("button","Remove");const record={row,claim,quote};del.onclick=()=>{controls.splice(controls.indexOf(record),1);row.remove()};row.append(del);controls.push(record);rows.append(row);
 }
 root.append(rows);if(task.arm!=="manual")for(const c of task.hints)add(c);
 const more=el("button","Add obligation");more.onclick=()=>add();root.append(more);
 const abstain=el("input");abstain.type="checkbox";const lab=el("label");lab.append(abstain,document.createTextNode(" No obligations found (remove any candidates first)"));root.append(el("div"),lab);
 const status=el("p");status.setAttribute("role","status");const save=el("button","Save and continue");root.append(status,save);
 start=performance.now();save.onclick=()=>{
  const candidates=controls.map(c=>({claim:c.claim.value.trim(),paragraph:"P1",quote:c.quote.value.trim()}));
  if((!candidates.length&&!abstain.checked)||(candidates.length&&abstain.checked)||candidates.some(c=>!c.claim||!c.quote)){status.textContent="Complete each obligation and source passage, or explicitly confirm no obligations.";return}
  report.records.push({case:task.id,arm:task.arm,seconds:Math.min(86400,(performance.now()-start)/1000),candidates});
  index++;if(index===tasks.length){root.hidden=true;$("finish").hidden=false}else render();
 };
}

$("llm-packet").onchange=async e=>{imported=null;try{
 const f=e.target.files[0];if(!f){$("packet-status").textContent="No capture loaded; literal-rule study.";return}if(f.size>1000000)throw Error();
 const d=JSON.parse(await f.text()),base=window.STUDY_DESIGN;
 if(d.schema!==1||d.suite!==base.suite||d.protocol!=="llm-human-crossover-v1"||!/^([a-f0-9]{64})$/.test(d.capture_sha256)||typeof d.model!=="string"||typeof d.version!=="string"||!Array.isArray(d.cases)||d.cases.length!==20)throw Error();
 for(let i=0;i<20;i++){const c=d.cases[i],b=base.cases[i];if(c.id!==b.id||JSON.stringify(c.source)!==JSON.stringify(b.source)||!Array.isArray(c.hints)||c.hints.length>20||c.hints.some(x=>["claim","paragraph","quote"].some(k=>typeof x[k]!=="string"||x[k].length>2000)))throw Error()}
 imported=d;$("packet-status").textContent="Capture loaded: "+d.model+" / "+d.version+". Provenance not independently authenticated.";
 }catch{$("packet-status").textContent="Invalid capture. No data loaded.";e.target.value=""}};
$("start").onclick=()=>{const cohort=$("cohort").value,d=imported||window.STUDY_DESIGN;report={schema:1,suite:d.suite,protocol:d.protocol,cohort,records:[]};if(imported)report.capture_sha256=d.capture_sha256;tasks=d.cases.map((c,i)=>({...c,arm:((i<10)===(cohort==="A"))?"manual":imported?"llm_assisted":"literal_assisted"}));index=0;$("setup").hidden=true;render()};
$("export").onclick=()=>{const u=URL.createObjectURL(new Blob([JSON.stringify(report,null,2)],{type:"application/json"})),a=el("a");a.href=u;a.download="cohort-"+report.cohort+".json";a.click();setTimeout(()=>URL.revokeObjectURL(u),2000)};
