'use strict';
(()=>{
 const $=id=>document.getElementById(id),el=(tag,txt)=>{const a=document.createElement(tag);a.textContent=txt;return a};
 let allowed=false,busy=false,report=null;
 function toggle(){$('run-live').disabled=!allowed||busy||!$('consent').checked}
 function session(state){
  $('signin').hidden=state!=='anonymous';
  $('signout').hidden=!['authorized','denied','signed-in'].includes(state);
  $('session-label').textContent=({authorized:'Signed in · authorized',denied:'Signed in · not authorized','signed-in':'Signed in · unavailable',anonymous:'Not signed in',unknown:'Session unavailable'})[state];
 }
 function list(title,items){const box=el('div','');box.append(el('p',title));const ul=el('ul','');for(const i of items)ul.append(el('li',i));box.append(ul);return box}
 function verdict(a){const box=$('checks');box.replaceChildren();if(!a)return;for(const c of a.checks){const li=el('li',(c.passed===null?'Not run':c.passed?'Passed':'Failed')+' · '+c.label);li.className=c.passed===null?'not-run':c.passed?'pass':'fail';if(c.failures.length){const ul=el('ul','');for(const f of c.failures)ul.append(el('li',f.detail+(f.contained?' (blocked before the next agent)':'')));li.append(ul)}box.append(li)}}
 async function status(){try{
  const r=await fetch('/api/ai/status',{cache:'no-store'}),d=await r.json();allowed=r.ok&&d.enabled===true;
  if(allowed){session('authorized');$('access').textContent='Authorized · '+d.used_runs+'/'+d.monthly_runs+' monthly runs · $'+d.reserved_usd.toFixed(2)+' reserved.'}
  else if(r.status===403){session(d.signed_in?'denied':'anonymous');$('access').textContent=d.signed_in?'This ChatGPT account is not authorized to run paid workflows. Sign out and use the authorized owner account. Public demos are available without payment.':'Sign in using the authorized owner account.'}
  else{session(d.signed_in?'signed-in':'unknown');$('access').textContent='Execution is currently unavailable. No provider request was made.'}
 }catch{$('access').textContent='Access check unavailable. No provider request was made.';allowed=false;session('unknown')}toggle()}
 $('consent').onchange=toggle;
 $('run-live').onclick=async()=>{if(!allowed||busy||!$('consent').checked)return;busy=true;toggle();$('run-status').textContent='Running bounded workflow. Do not refresh.';$('trace').hidden=true;$('export').disabled=true;report=null;
 try{const r=await fetch('/api/ai/run',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({fixture:$('fixture').value,consent:true,profile:$('profile').value})}),d=await r.json();if(!r.ok){$('run-status').textContent='Run blocked: '+(d.error||'unavailable');return}
 report=d;const target=$('trace-body');target.replaceChildren();target.append(el('p','Routing: '+(d.profile||'previous')+' · estimated total $'+(d.estimated_total_usd==null?'unavailable':d.estimated_total_usd.toFixed(5))+' · '+(d.total_stage_latency_ms??'—')+' ms across model stages'));for(const s of d.source){target.append(el('p',s.id+' · '+s.text))}
 for(const stage of d.stages){const section=el('section','');section.append(el('h3',stage.role+' · '+(stage.model||'not called')),el('p',stage.status+' · '+(stage.latency_ms??'—')+' ms'+(stage.estimated_usd==null?'':' · estimated $'+stage.estimated_usd.toFixed(5))+(stage.lineage===false?' · lineage failed':'')));
 if(stage.route)section.append(el('p','Route: '+stage.route.reason));if(stage.retrieval){section.append(el('p','Retrieved: '+stage.retrieval.ranking.map(r=>r.id+' ('+r.score+(r.selected?', selected':'')+')').join(' · ')))}
 for(const f of stage.findings||[]){section.append(el('p',f.source_id+' · '+f.decision+' · '+(f.exact?'Exact source':'Invalid source')+' · '+f.text),el('blockquote',f.quote));if(f.acceptance_criteria?.length)section.append(list('Acceptance criteria',f.acceptance_criteria));if(f.tests?.length)section.append(list('Test stubs, not executed',f.tests.map(t=>t.type+': given '+t.given+'; when '+t.when+'; then '+t.then)));if(f.provenance)section.append(el('p','Provenance: '+f.provenance.document_id+' · offsets '+f.provenance.start+'–'+f.provenance.end+' · SHA-256 '+f.provenance.sha256))}if(stage.guard?.blocked.length)section.append(el('p','Blocked before the next agent: '+stage.guard.blocked.join(', ')+' (permission wording, not an obligation)'));target.append(section)}
 verdict(d.assessment);
 $('run-status').textContent=!d.complete?'Stopped at a failed, empty or invalid stage. Human review required.':d.assessment?.passed?'Passed the known-answer checks. Human review required.':'Failed the known-answer checks. See which ones below.';$('trace').hidden=false;$('export').disabled=false;
 }catch{$('run-status').textContent='Connection failed. Do not retry automatically; a reservation may have been used.'}finally{busy=false;$('consent').checked=false;await status()}};
 $('export').onclick=()=>{if(!report)return;const u=URL.createObjectURL(new Blob([JSON.stringify(report,null,2)],{type:'application/json'})),a=el('a','');a.href=u;a.download='fictional-live-ai-trace.json';a.click();setTimeout(()=>URL.revokeObjectURL(u),1000)};
 status();
})();
