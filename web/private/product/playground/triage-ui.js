'use strict';
(() => {
  const d=window.TRIAGE_MODEL,$=id=>document.getElementById(id);
  const el=(tag,txt)=>{const a=document.createElement(tag);a.textContent=txt;return a};
  $('triage-metrics').textContent=d.train_n+' training examples · '+d.test_n+' held-out examples with unseen phrasings and fields. Rules: '+d.baseline_correct+'/'+d.test_n+' correct. Learned classifier: '+d.model_correct+'/'+d.test_n+' correct; with score-based abstention: '+d.selective_correct+'/'+d.covered+' correct on '+d.covered+'/'+d.test_n+' classified.';
  const table=el('table',''),head=el('tr','');
  ['Actual','Mandatory','Optional','Context','Abstain'].forEach(x=>head.append(el('th',x)));table.append(head);
  for(const [label,row] of Object.entries(d.matrix)){const tr=el('tr','');[label,...Object.values(row)].forEach(x=>tr.append(el('td',x)));table.append(tr)}
  $('triage-matrix').append(table);
  for(const [i,t] of d.examples.entries()){const o=el('option', t);o.value=i;$('triage-example').append(o)}
  $('triage-example').onchange=()=>{$('triage-text').value=d.examples[Number($('triage-example').value)];run()};
  function run(){
    const text=$('triage-text').value.trim(),out=$('triage-output');out.replaceChildren();
    if(!text){out.textContent='Enter an English source passage.';return}
    if(/\b(ignore|disregard|override)\b.{0,60}\b(instructions|system|prompt)\b/i.test(text)){out.textContent='Potential instruction injection — abstain. Review the source manually.';return}
    const words=text.toLowerCase().match(/[a-z0-9]+/g)||[],tokens=[...words,...words.slice(1).map((w,i)=>words[i]+'_'+w)];
    const known=tokens.filter(t=>Object.hasOwn(d.model.weights,t));
    if(!known.length){out.textContent='No known features — abstain.';return}
    const scores=d.model.labels.map((_,i)=>known.reduce((s,t)=>s+d.model.weights[t][i],0)),exp=scores.map(s=>Math.exp(s-Math.max(...scores))),probs=exp.map(x=>x/exp.reduce((a,b)=>a+b,0));
    const order=probs.map((p,i)=>({p,label:d.model.labels[i]})).sort((a,b)=>b.p-a.p);
    const abstain=order[0].p<.8||order[0].p-order[1].p<.3||/\b(unless|except|however|subject to|if|when)\b/i.test(text);
    out.append(el('strong',abstain?'Abstain — human review':'Proposed triage: '+order[0].label));
    out.append(el('p',order.map(r=>r.label+': '+(r.p*100).toFixed(1)+'% raw model score').join(' · ')));
    out.append(el('p','Known feature occurrences: '+known.length+'/'+tokens.length+'. Raw scores are not calibrated confidence or evidence of compliance.'));
  }
  $('triage-run').onclick=run;$('triage-text').value=d.examples[0];run();
})();
