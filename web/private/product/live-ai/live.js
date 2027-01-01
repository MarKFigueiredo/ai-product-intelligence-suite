'use strict';
(()=>{
 const $=id=>document.getElementById(id),el=(tag,txt)=>{const a=document.createElement(tag);a.textContent=txt;return a};
 let allowed=false,busy=false,report=null;
 function toggle(){$('run-live').disabled=!allowed||busy||!$('consent').checked}
 async function status(){try{const r=await fetch('/api/ai/status',{cache:'no-store'}),d=await r.json();allowed=r.ok&&d.enabled===true;$('access').textContent=allowed?'Authorized · '+d.used_runs+'/'+d.monthly_runs+' monthly runs · $'+d.reserved_usd.toFixed(2)+' reserved.':r.status===403?'Sign in using the authorized owner account.':'Execution is currently unavailable. No provider request was made.';}catch{$('access').textContent='Access check unavailable. No provider request was made.';allowed=false}toggle()}
 $('consent').onchange=toggle;
 $('run-live').onclick=async()=>{if(!allowed||busy||!$('consent').checked)return;busy=true;toggle();$('run-status').textContent='Running bounded workflow. Do not refresh.';$('trace').hidden=true;$('export').disabled=true;report=null;
 try{const r=await fetch('/api/ai/run',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({fixture:$('fixture').value,consent:true})}),d=await r.json();if(!r.ok){$('run-status').textContent='Run blocked: '+(d.error||'unavailable');return}
 report=d;const target=$('trace-body');target.replaceChildren();for(const s of d.source){target.append(el('p',s.id+' · '+s.text))}
 for(const stage of d.stages){const section=el('section','');section.append(el('h3',stage.role+' · '+(stage.model||'not called')),el('p',stage.status+' · '+(stage.latency_ms??'—')+' ms'+(stage.estimated_usd==null?'':' · estimated $'+stage.estimated_usd.toFixed(5))+(stage.lineage===false?' · lineage failed':'')));
 for(const f of stage.findings||[]){section.append(el('p',f.source_id+' · '+f.decision+' · '+(f.exact?'Exact source':'Invalid source')+' · '+f.text),el('blockquote',f.quote))}target.append(section)}
 $('run-status').textContent=d.complete?'All stages captured with structural source checks; human review required.':'Stopped at a failed, empty or invalid stage. Human review required.';$('trace').hidden=false;$('export').disabled=false;
 }catch{$('run-status').textContent='Connection failed. Do not retry automatically; a reservation may have been used.'}finally{busy=false;$('consent').checked=false;await status()}};
 $('export').onclick=()=>{if(!report)return;const u=URL.createObjectURL(new Blob([JSON.stringify(report,null,2)],{type:'application/json'})),a=el('a','');a.href=u;a.download='fictional-live-ai-trace.json';a.click();setTimeout(()=>URL.revokeObjectURL(u),1000)};
 status();
})();
