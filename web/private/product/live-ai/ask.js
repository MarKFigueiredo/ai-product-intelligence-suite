'use strict';
(()=>{
 const $=id=>document.getElementById(id),el=(tag,text)=>{const a=document.createElement(tag);if(text!==undefined)a.textContent=text;return a};
 const send=async(path,data)=>{const r=await fetch(path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)});let d={};try{d=await r.json()}catch{}return {ok:r.ok,status:r.status,...d}};
 const ERRORS={quota_exhausted:'The daily or monthly limit is reached. Nothing was charged.',index_incomplete:'The search is not ready yet. Nothing was charged.',search_failed:'The provider did not answer. The run was counted.',index_failed:'The provider did not answer. Try again; passages that are ready are not paid twice.'};
 async function setup(){let d;try{const r=await fetch('/api/ai/law',{cache:'no-store'});if(r.status===403){$('ask-status').textContent='Sign in with the owner account to ask a question.';return}if(!r.ok)throw Error();d=await r.json()}catch{$('ask-status').textContent='The search is not available now.';return}
  const ready=d.ready>=d.total;$('ask-setup').hidden=ready;$('ask-form').hidden=!ready;
  if(!ready)$('ask-setup-text').textContent=d.ready+' of '+d.total+' passages are ready. Preparing the rest is needed once and costs less than $0.01.'}
 $('ask-build').onclick=async()=>{$('ask-build').disabled=true;for(let i=0;i<20;i++){const d=await send('/api/ai/law/index',{consent:true});if(!d.ok){$('ask-status').textContent=ERRORS[d.error]||'The search could not be prepared.';break}$('ask-status').textContent=d.ready+' of '+d.total+' passages ready.';if(d.ready>=d.total){$('ask-status').textContent='The search is ready.';break}}$('ask-build').disabled=false;await setup()};
 $('ask-consent').onchange=()=>{$('ask-run').disabled=!$('ask-consent').checked};
 $('ask-form').onsubmit=async e=>{e.preventDefault();if(!$('ask-consent').checked)return;$('ask-run').disabled=true;$('ask-consent').checked=false;$('ask-answer').replaceChildren();$('ask-status').textContent='Searching 113 articles…';
  const d=await send('/api/ai/ask',{question:$('ask-question').value.trim(),consent:true}),box=$('ask-answer');
  if(!d.ok){$('ask-status').textContent=ERRORS[d.error]||'The question could not be answered.';return}
  $('ask-status').textContent=(d.complete?'':'The model did not return a valid answer. ')+(d.latency_ms/1000).toFixed(1)+' s · about $'+d.estimated_usd.toFixed(4)+(d.attempts.length>1?' · second attempt':'');
  if(!d.answerable)box.append(el('p','No answer with an exact quotation was found. The closest passages are below.'));
  for(const p of d.points){const text=el('p',p.text);text.className='answer';box.append(text,el('blockquote','“'+p.quote+'” (Article '+p.article+')'))}
  if(d.removed_points)box.append(el('p',d.removed_points+' point(s) were removed because the quotation does not exist in the law.'));
  const more=el('details');more.append(el('summary','Passages that were read, in order of relevance'));for(const p of d.passages){more.append(el('h3','Article '+p.article+' · search position '+p.search_rank),el('p',p.text.length>600?p.text.slice(0,600)+'…':p.text))}
  box.append(more,el('p','This explains the text of the law. It is not legal advice.'))};
 setup();
})();
