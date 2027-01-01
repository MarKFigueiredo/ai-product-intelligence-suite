"use strict";
const R=window.CorpusReview,$=id=>document.getElementById(id);
const el=(tag,txt)=>{const a=document.createElement(tag);if(txt!==undefined)a.textContent=txt;return a};
let packet,index=0,start=0;
function download(name){const url=URL.createObjectURL(new Blob([JSON.stringify(packet,null,2)],{type:"application/json"})),a=el("a");a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),2000)}
function select(values,chosen){const s=el("select");s.append(el("option","Select"));s.firstChild.value="";for(const v of values){const o=el("option",v.replaceAll("_"," "));o.value=v;s.append(o)}s.value=chosen||"";return s}
function update(){const n=packet.items.filter(R.completed).length;$("status").textContent=n+" / "+packet.items.length+" cases completed. Only saved case decisions enter the checkpoint.";$("export").disabled=n!==packet.items.length}
function render(){
 const item=packet.items[index],root=$("review");root.hidden=false;root.replaceChildren(el("h2","Case "+(index+1)+" of "+packet.items.length));
 const prev=el("button","Previous"),next=el("button","Next incomplete");prev.disabled=index===0;prev.onclick=()=>{index--;render()};next.onclick=()=>{const j=packet.items.findIndex((x,i)=>i>index&&!R.completed(x));if(j>=0){index=j;render()}else{const k=packet.items.findIndex(x=>!R.completed(x));if(k>=0){index=k;render()}}};root.append(prev,next,el("h3","Source text"));
 for(const s of item.source)root.append(el("p",s.id+" · "+s.text));
 root.append(el("h3","Reference obligations and missed items"));
 const checks=item.reference.map(g=>{const label=el("label"),box=el("input");box.type="checkbox";box.checked=item.missed_reference_ids.includes(g.id);label.append(box,document.createTextNode(" Missed · "+g.criterion));root.append(label,el("div"));return [g.id,box]});
 if(!checks.length)root.append(el("p","No reference obligations."));
 const controls=item.candidates.map((c,i)=>{
  const prior=item.candidate_decisions.find(x=>x.index===i)||{},section=el("section");section.className="card";section.append(el("h3","Candidate "+(i+1)),el("p",c.claim),el("p",c.paragraph+" · "+c.quote));
  const exact=item.source.some(s=>s.id===c.paragraph&&c.quote.trim()&&s.text.includes(c.quote));section.append(el("p",exact?"Exact text match; semantic support still requires review.":"No exact text match."));
  const s=select(R.support,prior.support),a=select(R.action,prior.action),r=el("textarea");r.rows=2;r.maxLength=2000;r.value=prior.rationale||"";r.placeholder="Required review rationale";
  for(const [text,input] of [["Support",s],["Decision",a],["Rationale",r]]){const l=el("label",text+" ");l.append(input);section.append(l,el("div"))}root.append(section);return {s,a,r};
 });
 if(!controls.length)root.append(el("p","No candidates. Review missed reference obligations before saving."));
 const confirm=el("input");confirm.type="checkbox";confirm.checked=false;const label=el("label");label.append(confirm,document.createTextNode(" I have reviewed all candidates and the missed-reference checklist."));root.append(label);
 const save=el("button","Save and next");root.append(el("div"),save);start=performance.now();
 save.onclick=()=>{const result={...item,candidate_decisions:controls.map((c,i)=>({index:i,support:c.s.value,action:c.a.value,rationale:c.r.value.trim()})),missed_reference_ids:checks.filter(c=>c[1].checked).map(c=>c[0]),review_seconds:Math.min(86400,(item.review_seconds||0)+(performance.now()-start)/1000)};
 if(!confirm.checked||!R.completed(result)){$("status").textContent="Complete all decisions and confirm the review before saving.";return}
 packet.items[index]=result;update();const j=packet.items.findIndex((x,i)=>i>index&&!R.completed(x));if(j>=0)index=j;else{const k=packet.items.findIndex(x=>!R.completed(x));if(k>=0)index=k}render()};
}
function open(text){packet=R.validate(JSON.parse(text));index=Math.max(0,packet.items.findIndex(x=>!R.completed(x)));$("checkpoint").disabled=false;update();render()}
function failed(err){packet=null;$("review").hidden=true;$("checkpoint").disabled=true;$("export").disabled=true;$("status").textContent=err.message}
$("packet").onchange=async e=>{try{const f=e.target.files[0];if(!f)return;if(f.size>8000000)throw Error("Packet too large.");open(await f.text())}catch(err){failed(err)}};
$("sample").onclick=async()=>{if(packet&&packet.items.some(R.completed)&&!confirm("Replace the review in progress? Download a checkpoint first if you want to keep it."))return;try{const r=await fetch("review-sample-30.json");if(!r.ok)throw Error("The 30-case packet could not be loaded.");open(await r.text());$("review").scrollIntoView()}catch(err){failed(err)}};
$("checkpoint").onclick=()=>download("blind-review-checkpoint.json");$("export").onclick=()=>download("blind-review-completed.json");
