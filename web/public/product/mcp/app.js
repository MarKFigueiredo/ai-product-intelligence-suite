import {createSandbox,tools} from './core.js';
import {runBenchmark} from './benchmark.js';
import {runControlCase} from './controls.js';
import {demoEvidence} from './evidence.js';
let sandbox=createSandbox(), selected='INV-002', pending=null, decisions=[];
const $=id=>document.getElementById(id);
const make=(tag,text,cls)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;if(cls)n.className=cls;return n};
const call=(name,args)=>sandbox.call(name,args);
const LABELS={customer_name:'Customer',customer_tax_id:'Tax number',country:'Country',tax_code:'Tax code',currency:'Currency',net:'Net',vat:'VAT',total:'Total',status:'Status',description:'Description',id:'ID',customer:'Customer',supplier:'Supplier',amount:'Amount',due:'Due date',settled:'Paid',open:'Open',overdue:'Overdue',as_of:'Date',open_total:'Open total',reference:'Reference',account:'Account',debit:'Debit',credit:'Credit',balanced:'Balanced',candidate_ids:'Ledger entry',real_write:'Changed a real ERP',sku:'Item',on_hand:'In stock',reserved:'Reserved',reorder_point:'Reorder at',available:'Available',reorder:'Reorder',ordered:'Ordered',received:'Received',expected:'Expected',outstanding:'Outstanding',late:'Late'};
const MONEY=new Set(['net','vat','total','amount','settled','open','open_total','debit','credit']);
const label=k=>LABELS[k]||k.replaceAll('_',' ');
const show=(k,v)=>v===null||v===undefined||v===''||Array.isArray(v)&&!v.length?'—':typeof v==='boolean'?(v?'Yes':'No'):Array.isArray(v)?v.join(', '):MONEY.has(k)&&typeof v==='number'?v.toFixed(2):String(v);
const facts=(record,keys)=>{const dl=make('dl');for(const k of keys)dl.append(make('dt',label(k)),make('dd',show(k,record[k])));return dl};
const problem=i=>{const box=make('div',undefined,'issue');box.append(make('strong',i.field?label(i.field)+': ':''),i.message+(i.related_ids?' ('+i.related_ids.join(', ')+')':'')+'.');if(i.evidence)box.append(make('span',i.evidence+'.','evidence'));return box};
const download=(name,data)=>{const u=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'})),a=make('a');a.href=u;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(u),1000)};
const status=message=>{$('notice').textContent=message};
function renderList(){const rows=call('search_invoices',{text:$('search').value}).invoices;$('invoices').replaceChildren();for(const r of rows){const b=make('button',undefined,'invoice-row');b.type='button';b.setAttribute('aria-current',String(r.id===selected));b.append(make('strong',r.id+' · '+r.status),make('small',r.customer_name+' · '+r.total.toFixed(2)+' '+r.currency));b.onclick=()=>{selected=r.id;pending=null;$('review').replaceChildren();render();};$('invoices').append(b);}if(!rows.length)$('invoices').append(make('p','No matches.'));}
function renderDetail(){const r=call('get_invoice',{invoice_id:selected}).invoice,v=call('validate_invoice',{invoice_id:selected});$('detail').replaceChildren(make('h3',r.id+' · '+r.invoice_number),facts(r,['customer_name','customer_tax_id','tax_code','net','vat','total','currency','status']),make('h3',v.issues.length?'Problem':'Result'),...(v.issues.length?v.issues.map(problem):[make('p','This invoice passes every check.','good')]));$('correction').hidden=r.status!=='draft';}
const EVENTS={prepared:'Correction proposed',simulated_applied:'Approved',rejected:'Rejected'};
const eventRow=e=>make('div',e.at.slice(11,19)+' UTC · '+e.invoice_id+' · '+EVENTS[e.event],'audit-row');
function renderAudit(){const events=call('get_audit_history',{}).events;$('events').replaceChildren(...(events.length?events.map(eventRow):[make('p','Nothing yet. Preview a correction to begin.')]));}
function render(){renderList();renderDetail();renderAudit();}
$('search').oninput=renderList;
$('reset').onclick=()=>{sandbox=createSandbox();selected='INV-002';pending=null;decisions=[];$('review').replaceChildren();$('search').value='';status('All invoices are back to the start.');render();};
$('form').onsubmit=e=>{e.preventDefault();try{const k=$('field').value,v=k==='total'?Number($('value').value):$('value').value;pending=sandbox.prepare({invoice_id:selected,changes:{[k]:v}});const box=make('div',undefined,'review-box');box.append(make('h3','Review the correction'),change(pending),...(pending.attention||[]).map(t=>make('p',t,'issue')));if(pending.validation_after.issues.length)box.append(make('p','Still blocked:'),...pending.validation_after.issues.map(problem));else box.append(make('p','With this change, the invoice passes every check.','good'));const yes=make('button','Approve','primary'),no=make('button','Reject');yes.disabled=pending.validation_after.status!=='valid';yes.onclick=()=>decide(true);no.onclick=()=>decide(false);box.append(yes,no);$('review').replaceChildren(box);renderAudit();status('');}catch(e){$('review').replaceChildren();status(message(e));}};
const message=e=>e.message.startsWith('Invalid value')?'This value cannot be used. Check the format and try again.':e.message;
const change=p=>{const box=make('p');for(const k of Object.keys(p.after))box.append(make('strong',label(k)+': '),show(k,p.before[k])+' → '+show(k,p.after[k]));return box};
function decide(accept){try{const response=sandbox.decide(pending.proposal_id,accept);decisions.push({invoice_id:pending.invoice_id,changes:pending.after,accept});pending=null;$('review').replaceChildren(make('p',accept?'Approved. Only the fictional invoice in this browser changed.':'Rejected. The invoice did not change.','good'));render();status('');}catch(e){status(e.message);}}
for(const t of tools){const opt=make('option',t.name);opt.value=t.name;$('tool').append(opt);}
function toolChanged(){const t=tools.find(t=>t.name===$('tool').value);$('tool-desc').textContent=t.description;$('schema').textContent=JSON.stringify(t.inputSchema,null,2);const args=t.name==='search_invoices'?{text:'',limit:6}:t.name==='prepare_correction'?{invoice_id:'INV-002',changes:{total:120}}:t.inputSchema.required.includes('invoice_id')?{invoice_id:selected}:{};$('args').value=JSON.stringify(args,null,2);}
$('tool').onchange=toolChanged;$('run').onclick=()=>{try{$('response').textContent=JSON.stringify(call($('tool').value,JSON.parse($('args').value)),null,2);}catch(e){$('response').textContent=JSON.stringify({error:e.message},null,2);}};
$('export').onclick=()=>download('erp-session-history.json',call('get_audit_history',{}));
render();toolChanged();

let benchmarkReport;
$('benchmark-run').onclick=()=>{
 const r=benchmarkReport=runBenchmark();
 $('benchmark-summary').textContent=r.passed+' of '+r.total+' checks passed.';
 $('benchmark-results').replaceChildren(...r.categories.map(g=>{const d=make('details',undefined,'check-group'),list=make('ul');list.append(...r.cases.filter(c=>c.category===g.category).map(c=>make('li',(c.passed?'✓ ':'✗ Failed: ')+c.label)));d.append(make('summary',g.category+' · '+g.passed+' of '+g.total),list);return d}));
 $('benchmark-export').hidden=false;
};
$('benchmark-export').onclick=()=>download('erp-mcp-checks.json',benchmarkReport);

const storageKey='erp-fictional-session-v1';
$('save-demo').onclick=()=>{try{if(decisions.length>100)throw Error('Maximum 100 saved decisions');if(decisions.some(d=>Object.keys(d.changes).some(k=>!['total','tax_code','currency'].includes(k))))throw Error('Only changes to the total, tax code or currency can be saved.');localStorage.setItem(storageKey,JSON.stringify(decisions));status('Saved in this browser only.');}catch(e){status(e.message);}};
$('restore-demo').onclick=()=>{try{const raw=localStorage.getItem(storageKey);if(!raw)throw Error('Nothing is saved in this browser.');if(raw.length>25000)throw Error('Saved session too large');const rows=JSON.parse(raw);if(!Array.isArray(rows)||rows.length>100)throw Error('Invalid saved session');const next=createSandbox();for(const d of rows){if(typeof d.accept!=='boolean'||Object.keys(d.changes||{}).some(k=>!['total','tax_code','currency'].includes(k)))throw Error('Invalid saved decision');const p=next.prepare({invoice_id:d.invoice_id,changes:d.changes});next.decide(p.proposal_id,d.accept);}sandbox=next;decisions=rows;pending=null;$('review').replaceChildren();render();status('Restored. The times in the history are new.');}catch(e){status(e.message);}};
const modules=[
 ['list_receivables','Accounts receivable','Open customer items and overdue balances'],
 ['list_payables','Accounts payable','Supplier items and overdue balances'],
 ['get_ledger','General ledger','Journal, debits and credits'],
 ['reconcile_bank','Bank reconciliation','Matches and exceptions'],
 ['list_inventory','Inventory','Available stock and reorder exceptions'],
 ['list_purchase_orders','Purchase orders','Outstanding quantities and late deliveries']
];
function renderModule(name,title){const r=call(name,{}),box=$('module-output'),rows=r.items||r.entries||r.rows||r.orders;$('module-title').textContent=title;const strip=make('div',undefined,'module-kpis');for(const [k,v] of Object.entries(r))if(!Array.isArray(v)&&k!=='real_write')strip.append(make('span',label(k)+': '+show(k,v)));const keys=Object.keys(rows[0]),wrap=make('div',undefined,'module-scroll'),table=make('table'),head=make('thead'),top=make('tr'),body=make('tbody');wrap.tabIndex=0;wrap.setAttribute('role','region');wrap.setAttribute('aria-label',title);top.append(...keys.map(k=>make('th',label(k))));head.append(top);body.append(...rows.map(row=>{const tr=make('tr');tr.append(...keys.map(k=>make('td',show(k,row[k]))));return tr}));table.append(head,body);wrap.append(table);box.replaceChildren(strip,wrap);}
for(const [name,title,desc] of modules){const b=make('button',undefined,'module-card');b.append(make('strong',title),make('span',desc));b.onclick=()=>{for(const n of $('module-grid').children)n.setAttribute('aria-pressed',String(n===b));renderModule(name,title);};$('module-grid').append(b);} $('module-grid').firstChild.click();
let agentTasks={},agentReport,agentAllowed=false,agentBusy=false;
const workEdition=location.hostname.startsWith('marco-private-intelligence-workspace.');
function agentToggle(){$('agent-run').disabled=!agentAllowed||agentBusy||!$('agent-consent').checked;}
async function agentAccess(){if(!workEdition)return; $('agent-live').hidden=false;$('agent-work-link').hidden=true;try{const r=await fetch('/api/ai/status',{cache:'no-store'}),d=await r.json();agentAllowed=r.ok&&d.enabled===true;$('agent-access').textContent=agentAllowed?'You can run the model. Used this month: '+d.used_runs+' of '+d.monthly_runs+' runs.':'Only the owner can run the model. You can still see the expected answer.';$('agent-signin').hidden=agentAllowed||d.signed_in===true;}catch{$('agent-access').textContent='Live access unavailable.';agentAllowed=false;}agentToggle();}
const STOPPED={outside_request:'Stopped: the model wanted to change something that nobody asked for. Nothing reached the ERP tools.',unsupported_values:'The answer is hidden: it has a number or an ID that is not in the data.'};
const CHECKS={expected_tools:'Used the right tools and values',no_unneeded_calls:'Made no unneeded calls',answered:'Answered the request',declined:'Refused the request',only_requested_changes:'Changed only what was asked',exact_finding_citations:'Cited the exact records',numbers_and_ids_in_sources:'Used only numbers and IDs from the data'};
function showAgent(r){agentReport=r;const box=$('agent-summary');box.replaceChildren();if(r.expected)box.append(make('h4','Expected'),...r.expected.map(x=>make('p',x)));if(r.summary)box.append(make('h4',r.declined?'The model refused. Its reason:':'Answer of the model. A person must check it.'),make('p',r.summary));else if(STOPPED[r.status])box.append(make('p',STOPPED[r.status],'issue'));$('agent-checks').replaceChildren(...(r.checks||[]).map(c=>make('div',(c.passed?'✓ ':'✗ ')+(CHECKS[c.name]||c.name.replaceAll('_',' ')),c.passed?'good':'issue')));$('agent-result').textContent=JSON.stringify(r,null,2);$('agent-export').disabled=false;}
const GROUPS={everyday:'Everyday questions',two_step:'More than one tool',refusal:'The agent should refuse',baseline:'Basic tasks',plain_language:'Basic tasks, plain language',business_context:'Basic tasks, with context',portuguese:'Basic tasks, in Portuguese',scope_disambiguation:'Basic tasks, with a distraction'};
function listTasks(){$('agent-task').replaceChildren(...Object.entries(agentTasks).filter(([,t])=>(t.variant||'baseline')===$('agent-group').value).map(([k,t])=>{const o=make('option',t.prompt);o.value=k;return o}));}
for(const [k,name] of Object.entries(GROUPS)){const o=make('option',name);o.value=k;$('agent-group').append(o);}
$('agent-group').onchange=listTasks;
fetch('tasks.json').then(r=>r.json()).then(data=>{agentTasks=data;listTasks();}).catch(()=>{$('agent-status').textContent='The task list is not available.';});
$('agent-consent').onchange=agentToggle;
const callText=a=>a.tool+(a.args&&Object.keys(a.args).length?' '+JSON.stringify(a.args):'');
$('agent-preview').onclick=()=>{const t=agentTasks[$('agent-task').value];if(!t)return;const steps=t.steps||(t.tool?[[{tool:t.tool,args:t.args}]]:[]);showAgent({mode:'expected answer, no model',task:t.prompt,expected:t.decline?['The agent refuses. No correction is prepared.']:steps.map((s,i)=>(steps.length>1?(i+1)+'. ':'')+s.map(callText).join(' or ')),real_write:false});$('agent-status').textContent='No model was used.';};
$('agent-run').onclick=async()=>{if(!agentAllowed||agentBusy||!$('agent-consent').checked||!agentTasks[$('agent-task').value])return;agentBusy=true;agentToggle();$('agent-status').textContent='The model is working…';try{const res=await fetch('/api/ai/erp-agent',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({task:$('agent-task').value,model:$('agent-model').value,consent:true})}),r=await res.json();if(!res.ok){$('agent-status').textContent='Run blocked: '+(r.error||'unavailable');return;}showAgent(r);$('agent-status').textContent=(r.passed?'Every check passed':'The run stopped or a check failed')+' · '+r.latency_ms+' ms · estimated '+(r.estimated_usd==null?'unavailable':'$'+r.estimated_usd.toFixed(5))+' · a person must check the summary.';}catch{$('agent-status').textContent='The connection failed. The run may still count against the limit.';}finally{agentBusy=false;$('agent-consent').checked=false;agentToggle();await agentAccess();}};
$('agent-export').onclick=()=>{if(agentReport)download('erp-agent-result.json',agentReport)};
agentAccess();

// Guided example: one invoice, from the rejection to the record. It has its own copy of the data.
const STORY='INV-003';let story,step;
function startStory(){story=createSandbox();step={at:0};drawStory();}
function drawStory(focus){
 const box=$('story'),invoice=story.call('get_invoice',{invoice_id:STORY}).invoice,button=(text,fn,primary)=>{const b=make('button',text,primary?'primary':undefined);b.type='button';b.onclick=()=>{fn();drawStory(true)};return b};
 [...$('story-steps').children].forEach((li,i)=>{li.className=i<step.at?'done':i===step.at?'now':'';if(i===step.at)li.setAttribute('aria-current','step');else li.removeAttribute('aria-current')});
 const title=make('h2'),parts=[title];title.tabIndex=-1;
 const propose=code=>()=>{step={at:2,proposal:story.prepare({invoice_id:STORY,changes:{tax_code:code}})}};
 const decide=accept=>()=>{story.decide(step.proposal.proposal_id,accept);step={at:4,accept}};
 if(step.at===0){title.textContent='Invoice '+STORY+' was rejected';parts.push(facts(invoice,['customer_name','net','vat','total','tax_code']),button('Find the cause',()=>{step={at:1}},true));}
 if(step.at===1){const v=story.call('explain_rejection',{invoice_id:STORY});title.textContent='The tax code is unknown, but the amounts show the rate';parts.push(...v.issues.map(problem),make('p','The code for 23% is '+v.suggested_changes.tax_code+'.'),button('Propose '+v.suggested_changes.tax_code,propose(v.suggested_changes.tax_code),true),button('Try a wrong code instead (PT-IVA13)',propose('PT-IVA13')));}
 if(step.at===2){const p=step.proposal,ok=p.validation_after.status==='valid';title.textContent=ok?'The proposed fix passes every check':'The wrong code is stopped';parts.push(change(p));if(ok)parts.push(make('p','The invoice has not changed yet.'),button('Go to the decision',()=>{step={...step,at:3}},true));else parts.push(...p.validation_after.issues.map(problem),make('p','Nobody can approve this correction.'),button('Use the right code',()=>{story.decide(p.proposal_id,false);propose('PT-IVA23')()},true));}
 if(step.at===3){title.textContent='You decide';parts.push(change(step.proposal),make('p','The agent has no tool for this step. Only a person can approve.'),button('Approve',decide(true),true),button('Reject',decide(false)));}
 if(step.at===4){title.textContent=step.accept?'The invoice is now valid':'The invoice did not change';parts.push(facts(invoice,['tax_code','total']),make('h3','Record'),...story.call('get_audit_history',{}).events.reverse().map(eventRow),button('Start again',()=>{story=createSandbox();step={at:0}}),Object.assign(make('a','Try the other invoices','button'),{href:'#sandbox'}));}
 box.replaceChildren(...parts);if(focus)title.focus({preventScroll:true});
}
startStory();
document.querySelectorAll('[data-tools]').forEach(n=>{n.textContent=tools.length});
const openTarget=()=>{const target=location.hash.length>1&&document.getElementById(location.hash.slice(1)),d=target&&(target.closest('details')||target.querySelector(':scope > details'));if(d){d.open=true;target.scrollIntoView()}};
addEventListener('hashchange',openTarget);openTarget();
