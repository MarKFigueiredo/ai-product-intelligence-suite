'use strict';
(()=>{const d=window.REAL_RUN,$=id=>document.getElementById(id),el=(tag,txt)=>{const a=document.createElement(tag);a.textContent=txt;return a};
const table=(heads,rows)=>{const t=el('table',''),h=el('tr','');heads.forEach(x=>h.append(el('th',x)));t.append(h);rows.forEach(row=>{const tr=el('tr','');row.forEach(x=>tr.append(el('td',x)));t.append(tr)});$('real-run-table').append(t)};
const dollars=x=>x==null?'Not captured':'$'+x.toFixed(5);
table(['Model snapshot','Prompt','Captured','Exact quotes','False positive controls','Median latency','Est. text cost'],d.runs.map(r=>[r.model,r.prompt,r.captured+'/'+r.attempted,r.exact_citations+'/'+r.candidate_count,r.false_positive_controls+'/'+r.negative_controls,Math.round(r.median_latency_ms)+' ms',dollars(r.estimated_usd)]));
for(const r of d.runs.filter(r=>r.sample)){const box=el('div','');box.append(el('strong',r.model+' · '+r.prompt+' · '+r.sample.family),el('p',r.sample.candidates.map(c=>c.claim+' | Source: '+c.quote).join(' / ')));$('real-run-examples').append(box)}
})();
