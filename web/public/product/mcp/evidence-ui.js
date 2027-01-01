import {demoEvidence} from './evidence.js';
const $=id=>document.getElementById(id);
const el=(tag,text,cls)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;if(cls)n.className=cls;return n};
let current,selected;const decisions=new Map();
const key=i=>current.batch.connector+':'+i;
function updateCounts(){$('records-count').textContent=current.batch.count;$('findings-count').textContent=current.review.findings.length;$('review-count').textContent=current.review.review_count;$('decisions-count').textContent=current.review.findings.filter((f,i)=>decisions.has(key(i))).length;}
function showFields(){
 $('field-table').replaceChildren();const r=current.batch.records.find(r=>r.evidence_id===selected);if(!r)return;
 const t=el('table');const h=el('tr');for(const v of ['Canonical field','Value','Vendor field'])h.append(el('th',v));const head=el('thead');head.append(h);t.append(head);const body=el('tbody');
 for(const [k,v] of [['id',r.id],...Object.entries(r.fields)]){const row=el('tr');row.append(el('td',k),el('td',v===null?(r.invalid.includes(k)?'Invalid format':'Not supplied'):String(v)),el('td',r.provenance[k]?.source_field??'Not verified'));body.append(row);}
 t.append(body);$('field-table').append(t,el('p','Not mapped by this adapter: '+r.unavailable.join(', '),'muted'));
}
function showRecords(){const box=$('record-list');box.replaceChildren();for(const r of current.batch.records){const b=el('button',undefined,'connector-card');b.type='button';b.setAttribute('aria-pressed',String(selected===r.evidence_id));b.append(el('strong',r.id),el('span',r.kind.replaceAll('_',' ')));b.onclick=()=>{selected=r.evidence_id;showRecords();showFields()};box.append(b);}}
function showFindings(){const box=$('finding-list');box.replaceChildren();$('queue-status').textContent=current.review.findings.length?'Review flagged records and choose a disposition.':'No configured rule was triggered in this sample. This is not a clean-ledger assertion.';
 current.review.findings.forEach((f,i)=>{const card=el('article',undefined,'evidence-finding');card.append(el('span',f.severity==='review'?'REVIEW REQUIRED':'INFORMATION','connection-state'),el('h4',f.code.replaceAll('_',' ')),el('p',f.message));
 for(const ref of f.evidence){const r=current.batch.records.find(r=>r.evidence_id===ref),btn=el('button','Inspect '+r.id,'evidence-ref');btn.onclick=()=>{selected=ref;showRecords();showFields();$('field-table').scrollIntoView({block:'nearest'});};card.append(btn);}
 const label=el('label','Human disposition');const select=el('select');select.setAttribute('aria-label','Disposition for '+f.code+' '+(i+1));for(const [v,t] of [['','Not reviewed'],['confirm','Confirm need for review'],['dismiss','Dismiss as non-issue'],['defer','Defer for more evidence']]){const opt=el('option',t);opt.value=v;select.append(opt)}select.value=decisions.get(key(i))?.disposition||'';select.onchange=()=>{if(select.value)decisions.set(key(i),{disposition:select.value,reviewed_at:new Date().toISOString()});else decisions.delete(key(i));updateCounts()};label.append(select);card.append(label);box.append(card);});
}
function render(){current=demoEvidence($('provider').value);selected=current.batch.records[0]?.evidence_id;showRecords();showFields();showFindings();updateCounts();$('limitations').replaceChildren(...current.review.limitations.map(x=>el('li',x)));}
$('provider').onchange=render;
$('review-export').onclick=()=>{const payload={...current,dispositions:current.review.findings.flatMap((f,i)=>decisions.has(key(i))?[{finding_index:i,code:f.code,...decisions.get(key(i))}]:[]),storage:'session-only',write_enabled:false};const url=URL.createObjectURL(new Blob([JSON.stringify(payload,null,2)],{type:'application/json'}));const a=el('a');a.href=url;a.download='erp-evidence-'+current.batch.connector+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);};
render();
