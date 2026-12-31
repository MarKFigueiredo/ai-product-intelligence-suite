'use strict';
const $=id=>document.getElementById(id);
let benchmark,hash,raw,view,selected=0,review={};
const el=(tag,txt,cls)=>{const a=document.createElement(tag);if(txt!==undefined)a.textContent=txt;if(cls)a.className=cls;return a};
const clear=a=>a.replaceChildren();
function pill(txt,cls=''){return el('span',txt,'pill '+cls)}
function show(){
 $('mode').textContent=view.mode==='simulation'?'Scripted demonstration':'Imported API trace · unverified provenance';
 const m=$('metrics');clear(m);m.hidden=false;
 for(const [label,n] of [['Extracted candidates',view.candidates.length],['Exact source links',view.eligible.length],['Downstream stages',view.stages.length+'/3'],['Challenger findings',view.concerns.length]]){const c=el('div',undefined,'card stat');c.append(el('strong',n),el('span',label));m.append(c)}
 const steps=$('steps');clear(steps);AgentPlay.named.forEach((name,i)=>{const btn=el('button',name);btn.setAttribute('aria-current',String(i===selected));btn.disabled=i>view.stages.length;btn.onclick=()=>{selected=i;showSteps()};steps.append(btn)});
 showSteps();showGate();showTelemetry();
}
function table(headers,rows){
 const wrap=el('div',undefined,'table-wrap'),t=el('table'),h=el('thead'),hr=el('tr');headers.forEach(v=>hr.append(el('th',v)));h.append(hr);t.append(h);const b=el('tbody');rows.forEach(row=>{const tr=el('tr');row.forEach(v=>tr.append(el('td',v)));b.append(tr)});t.append(b);wrap.append(t);return wrap;
}
function showTelemetry(){
 const target=$('telemetry');clear(target);
 if(!view.telemetry.length){target.append(el('p',view.mode==='simulation'?'No measured calls in a scripted trace.':'No call telemetry in this imported report.','muted'));return}
 target.append(table(['Role','Provider / model','Version','Status','Latency','Tokens returned'],view.telemetry.map(e=>[e.role,e.model,e.version,e.status+(e.failure?' · '+e.failure:''),Math.round(e.latency)+' ms',Object.entries(e.usage).map(([k,v])=>k.replaceAll('_',' ')+': '+v).join(' · ')||'—'])));
}
$('corpus').onchange=async()=>{
 const f=$('corpus').files[0];if(!f)return;
 try{
  if(f.size>1000000)throw Error('File exceeds 1 MB.');
  const r=AgentPlay.inspectCorpus(JSON.parse(await f.text())),box=$('corpus-results');clear(box);
  $('corpus-status').textContent=r.attempted+'/'+r.requested+' planned attempts in imported manifest. '+(r.matched?'Same attempted case sets; successful subsets may differ.':'Different attempted case sets; do not make a direct ranking.')+' Semantic review pending.';
  const pct=(n,d)=>d?Math.round(100*n/d)+'% ('+n+'/'+d+')':'—';
  box.append(table(['Model / version','Captured / attempted','Exact quotes','Control abstention','Median latency'],r.groups.map(g=>[g.model+' · '+g.versions.join(', '),g.captured+'/'+g.attempted,pct(g.exact,g.candidates),pct(g.abstainedControls,g.controls),g.median===null?'—':Math.round(g.median)+' ms'])));
 }catch(e){clear($('corpus-results'));$('corpus-status').textContent='Import rejected: '+e.message}finally{$('corpus').value=''}
};
function showSteps(){
 Array.from($('steps').children).forEach((btn,i)=>btn.setAttribute('aria-current',String(i===selected)));
 const d=$('details');clear(d);
 if(selected===0){
 d.append(el('p',view.model+' · '+view.version,'muted'));
 for(const c of view.candidates){const a=el('div',undefined,'row-item');a.append(pill(c.exact?'Exact citation':'No exact citation',c.exact?'':'bad'),el('h3',c.id+' · '+c.paragraph),el('p',c.claim),el('blockquote',c.quote||'(empty citation)','quote'));d.append(a)}
 if(!view.candidates.length)d.append(el('p','No candidates.'));
 }else{
 const s=view.stages[selected-1];d.append(el('p',s.model+' · '+s.version+(s.latency===null?'':' · '+s.latency+' ms')+(s.usage.total_tokens===undefined?'':' · '+s.usage.total_tokens+' tokens'),'muted'));
 for(const r of s.rows){const a=el('div',undefined,'row-item');a.append(pill(!r.valid?'Invalid lineage':r.finding==='concern'?'Concern':r.finding==='no_concern'?'No concern reported':'Draft',!r.valid||r.finding==='concern'?'bad':'neutral'),el('h3',r.obligation_id+' · '+r.paragraph),el('p',r.text),el('blockquote',r.quote||'(empty citation)','quote'));d.append(a)}
 }
}
function showGate(){
 const gate=$('gate');clear(gate);gate.append(el('strong',view.blocked?'Blocked — issues need review':'Human review required — structural checks passed'),pill('Release not authorised','warn'));
 const issues=$('issues');clear(issues);if(view.problems.length){const list=el('ul');for(const issue of view.problems)list.append(el('li',issue));issues.append(list)}
 const rs=$('reviews');clear(rs);
 for(const c of view.candidates){
  const r=el('div',undefined,'review-row');r.append(el('strong',c.id+' · '+c.claim));
  const l=el('label','Decision'),s=el('select');s.setAttribute('aria-label','Decision for '+c.id);
  for(const [value,name] of [['pending','Pending'],['accept','Accept for planning'],['correct','Correction required'],['reject','Reject']]){const opt=el('option',name);opt.value=value;if(value==='accept'&&(!c.exact||view.blocked))opt.disabled=true;s.append(opt)}
  s.value=review[c.id]?.decision||'pending';l.append(s);
  const rlabel=el('label','Rationale'),input=el('input');input.placeholder='Record your reasoning';input.maxLength=2000;input.value=review[c.id]?.reason||'';rlabel.append(input);
  const update=()=>{review[c.id]={decision:s.value,reason:input.value};updateExport()};s.onchange=update;input.oninput=update;
  r.append(l,rlabel);rs.append(r);
 }
 updateExport();
}
function updateExport(){$('export').disabled=!view.candidates.length||!view.candidates.every(c=>review[c.id]?.decision!=='pending'&&review[c.id]?.decision&&review[c.id]?.reason.trim())}
function load(r){const inspected=AgentPlay.inspect(benchmark,r,hash);raw=r;view=inspected;review={};selected=0;show();$('status').textContent=view.mode==='simulation'?'Scripted trace generated locally. No LLM was called.':'Imported report inspected locally. Provider identity has not been authenticated.'}
$('run').onclick=()=>load(AgentPlay.simulation(benchmark,hash,$('variant').value));
$('import').onchange=async()=>{const f=$('import').files[0];if(!f)return;try{if(f.size>1000000)throw Error('File exceeds 1 MB.');load(JSON.parse(await f.text()))}catch(e){$('status').textContent='Import rejected: '+e.message}finally{$('import').value=''}};
$('export').onclick=()=>{if($('export').disabled)return;const data={schema:1,benchmark:benchmark.id,benchmark_sha256:hash,trace:raw,review,verification:{problems:view.problems,release_authorized:false},reviewed_utc:new Date().toISOString()};const url=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}));const a=el('a');a.href=url;a.download='agent-review.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),2000)};
(async()=>{try{const r=await fetch('../evaluation/benchmark.json');if(!r.ok)throw Error('Source unavailable.');const bytes=await r.arrayBuffer();hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))).map(b=>b.toString(16).padStart(2,'0')).join('');benchmark=JSON.parse(new TextDecoder().decode(bytes));for(const p of benchmark.source){const a=el('div',undefined,'source-item');a.append(el('b',p.id),el('p',p.text));$('source').append(a)}$('run').disabled=false;$('import').disabled=false;load(AgentPlay.simulation(benchmark,hash,$('variant').value))}catch(e){$('status').textContent='Unable to initialise: '+e.message}})();
