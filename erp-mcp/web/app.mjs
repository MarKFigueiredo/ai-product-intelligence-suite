import {createSandbox,tools} from './core.js';
import {runBenchmark} from './benchmark.js';
let sandbox=createSandbox(), selected='INV-002', pending=null;
const $=id=>document.getElementById(id);
const make=(tag,text,cls)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;if(cls)n.className=cls;return n};
const call=(name,args)=>sandbox.call(name,args);
const status=message=>{$('notice').textContent=message};
function renderList(){const rows=call('search_invoices',{text:$('search').value}).invoices;$('invoices').replaceChildren();for(const r of rows){const b=make('button',undefined,'invoice-row');b.type='button';b.setAttribute('aria-current',String(r.id===selected));b.append(make('strong',r.id+' · '+r.status),make('small',r.customer_name+' · '+r.total.toFixed(2)+' '+r.currency));b.onclick=()=>{selected=r.id;pending=null;$('review').replaceChildren();render();};$('invoices').append(b);}if(!rows.length)$('invoices').append(make('p','No matches.'));}
function renderDetail(){const r=call('get_invoice',{invoice_id:selected}).invoice,v=call('validate_invoice',{invoice_id:selected});$('detail').replaceChildren(make('h3',r.id+' · '+r.invoice_number));const dl=make('dl');for(const k of ['customer_name','customer_tax_id','country','tax_code','currency','total','status'])dl.append(make('dt',k.replaceAll('_',' ')),make('dd',String(r[k]===null||r[k]===undefined||r[k]===''?'—':r[k])));$('detail').append(dl,make('h3','Validation'));if(v.issues.length)for(const issue of v.issues)$('detail').append(make('div',issue.message+' · '+issue.field+(issue.related_ids?' · '+issue.related_ids.join(', '):''),'issue'));else $('detail').append(make('p','All configured demo checks passed.','good'));$('correction').hidden=r.status!=='draft';}
function renderAudit(){const events=call('get_audit_history',{}).events;$('events').replaceChildren();if(!events.length)$('events').append(make('p','No events yet. Prepare a correction to begin.'));for(const e of events)$('events').append(make('div',e.event+' · '+e.invoice_id+' · '+e.at,'audit-row'));}
function render(){renderList();renderDetail();renderAudit();}
$('search').oninput=renderList;
$('reset').onclick=()=>{sandbox=createSandbox();selected='INV-002';pending=null;$('review').replaceChildren();$('search').value='';status('Sandbox reset.');render();};
$('form').onsubmit=e=>{e.preventDefault();try{const k=$('field').value,v=k==='total'?Number($('value').value):$('value').value;pending=sandbox.prepare({invoice_id:selected,changes:{[k]:v}});const box=make('div',undefined,'review-box');box.append(make('h3','Review proposal'),make('p','Current: '+JSON.stringify(pending.before)),make('p','Proposed: '+JSON.stringify(pending.after)),make('p','After correction: '+pending.validation_after.status));for(const issue of pending.validation_after.issues)box.append(make('p',issue.message,'issue'));const yes=make('button','Approve simulation','primary'),no=make('button','Reject proposal');yes.disabled=pending.validation_after.status!=='valid';yes.onclick=()=>decide(true);no.onclick=()=>decide(false);box.append(yes,no,make('p','Only the browser fixture changes. No real ERP write.'));$('review').replaceChildren(box);renderAudit();status('Proposal prepared. Review the differences.');}catch(e){status(e.message);}};
function decide(accept){try{const response=sandbox.decide(pending.proposal_id,accept);pending=null;$('review').replaceChildren(make('p',response.status.replaceAll('_',' '),'good'));render();status('Decision recorded in the sandbox.');}catch(e){status(e.message);}}
for(const t of tools){const opt=make('option',t.name);opt.value=t.name;$('tool').append(opt);}
function toolChanged(){const t=tools.find(t=>t.name===$('tool').value);$('tool-desc').textContent=t.description;$('schema').textContent=JSON.stringify(t.inputSchema,null,2);const args=t.name==='search_invoices'?{text:'',limit:6}:t.name==='prepare_correction'?{invoice_id:'INV-002',changes:{total:120}}:t.inputSchema.required.includes('invoice_id')?{invoice_id:selected}:{};$('args').value=JSON.stringify(args,null,2);}
$('tool').onchange=toolChanged;$('run').onclick=()=>{try{$('response').textContent=JSON.stringify(call($('tool').value,JSON.parse($('args').value)),null,2);}catch(e){$('response').textContent=JSON.stringify({error:e.message},null,2);}};
$('export').onclick=()=>{const blob=new Blob([JSON.stringify(call('get_audit_history',{}),null,2)],{type:'application/json'}),url=URL.createObjectURL(blob),a=make('a');a.href=url;a.download='erp-sandbox-audit.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);};
render();toolChanged();

let benchmarkReport;
$('benchmark-run').onclick=()=>{
 benchmarkReport=runBenchmark();
 $('benchmark-summary').textContent=benchmarkReport.passed+'/'+benchmarkReport.total+' passed · synthetic controls';
 $('benchmark-groups').replaceChildren(...benchmarkReport.categories.map(g=>make('div',g.category+' · '+g.passed+'/'+g.total,'audit-row')));
 $('benchmark-results').replaceChildren(...benchmarkReport.cases.map(c=>make('div',c.id+' · '+(c.passed?'PASS':'FAIL')+' · '+c.label,'audit-row')));
 $('benchmark-export').disabled=false;
};
$('benchmark-export').onclick=()=>{if(!benchmarkReport)return;const u=URL.createObjectURL(new Blob([JSON.stringify(benchmarkReport,null,2)],{type:'application/json'})),a=make('a');a.href=u;a.download='erp-mcp-benchmark.json';a.click();setTimeout(()=>URL.revokeObjectURL(u),1000);};
