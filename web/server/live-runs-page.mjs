/** Build the public page of recorded real runs. Use --check in CI. Put repeat-runs.mjs output in repeat-results.json to publish it. */
import fs from 'node:fs';
import vm from 'node:vm';
import {assess,fixtureSource} from './ai-runtime.mjs';
const at=p=>new URL(p,import.meta.url),read=p=>fs.readFileSync(at(p),'utf8');
const esc=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
export function recordedRuns(){
 const box={};vm.runInNewContext(read('../public/product/playground/rag-routing-report.js'),{window:box});
 const routing=box.RAG_ROUTING_RUNS.filter(r=>r.fixture==='product').map(r=>({id:r.profile,fixture:'product',captured:'2027-01-01',note:r.profile==='economy'?'Nano for every role. Captured for the routing comparison.':'Captured for the routing comparison.',stages:r.stages}));
 return [...JSON.parse(read('recorded-live-runs.json')).runs,...routing].map(r=>({...r,assessment:assess(r.fixture,fixtureSource(r.fixture),r.stages)}));
}
const NAMES={failed:'Run A',repeat:'Run B',evidence:'Run C',economy:'Run D',litigation:'Litigation run'};
const state=c=>c.passed===null?'<span class="pill neutral">Not run</span>':c.passed?'<span class="pill">Passed</span>':'<span class="pill bad">Failed</span>';
const money=r=>'$'+r.stages.reduce((a,s)=>a+s.estimated_usd,0).toFixed(4),seconds=r=>(r.stages.reduce((a,s)=>a+s.latency_ms,0)/1000).toFixed(1)+' s';
const trace=r=>'<details><summary>'+NAMES[r.id]+': full trace, '+r.stages.length+' model calls, '+seconds(r)+', about '+money(r)+'</summary><p class="muted">'+esc(r.note)+'</p>'+r.stages.map(s=>'<h3>'+esc(s.role.replace('_',' '))+' · '+esc(s.model)+'</h3><ul>'+s.findings.map(f=>'<li><b>'+esc(f.source_id)+'</b> · '+esc(f.decision)+' · '+esc(f.text)+'</li>').join('')+'</ul>').join('')+'</details>';
const sources=id=>'<ul>'+fixtureSource(id).map(s=>'<li><b>'+s.id+'</b> · '+esc(s.text)+'</li>').join('')+'</ul>';
const table=(head,rows)=>'<div class="scroll"><table><thead><tr>'+head.map(h=>'<th>'+h+'</th>').join('')+'</tr></thead><tbody>'+rows.map(r=>'<tr>'+r.map(c=>'<td>'+c+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>';
export function page(edition){
 const runs=recordedRuns(),product=runs.filter(r=>r.fixture==='product'),lit=runs.find(r=>r.fixture==='litigation');
 const wrong=product.filter(r=>r.assessment.checks.find(c=>c.id==='only_obligations').passed===false).length;
 const lab=(edition==='public'?'https://marco-private-intelligence-workspace.sprystarling64.chatgpt.site/product/live-ai/':'../live-ai/');
 const repeatFile=at('repeat-results.json');let repeated='';
 if(fs.existsSync(repeatFile)){const r=JSON.parse(fs.readFileSync(repeatFile,'utf8'));
  repeated='<section class="card"><h2>After the fixes: '+r.runs+' repeated runs</h2><p>'+r.all_checks_passed+' of '+r.runs+' runs passed every check, on '+esc(r.date)+'.</p>'+table(['Check','Passed','Failed','Blocked before the next agent'],r.checks.map(c=>[esc(c.label),c.passed+' of '+r.runs,c.failed,c.contained]))+'</section>\n'}
 return '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src \'self\';style-src \'self\';object-src \'none\';base-uri \'none\';form-action \'none\'"><title>AI Product Intelligence | Recorded live runs</title><link rel="stylesheet" href="../../style.css"><link rel="stylesheet" href="live-runs.css"></head><body>\n'
 +'<header><div class="topbar"><a class="brand" href="../"><span class="mark">PI</span>AI Product Intelligence</a><a href="../playground/" class="subtle">Agent Playground</a></div></header>\n'
 +'<main class="container"><div class="hero"><div class="eyebrow">Recorded live runs · 1 January 2027</div><h1>The same model, the same prompt, a different answer</h1><p class="muted">These are real OpenAI responses, recorded and not edited. In '+wrong+' of '+product.length+' runs of the same example, the first agent turned an optional step into an obligation, and the site reported success.</p></div>\n'
 +'<section class="card"><h2>What went wrong in Run A</h2><p>The fourth sentence says that a reviewer <b>may</b> inspect the original record, and that this is optional. The first agent had been told to leave permissions out, but it included this one.</p><ol><li>The second agent wrote a requirement for it.</li><li>The third agent wrote a test for it.</li><li>The fourth agent, whose job is to object, asked for another test instead of rejecting it.</li><li>The page said that all stages were captured, because it only checked the quotations and the links between agents.</li></ol><p>A correct quotation does not make a correct conclusion.</p><h3>The source</h3>'+sources('product')+'</section>\n'
 +'<section class="card"><h2>The four runs against the known answer</h2><p>Fixed rules compare each run with the correct answer. No model grades another. The answer and the checks were written after these runs, and the prompts did not yet ask for acceptance criteria.</p>'+table(['Check',...product.map(r=>NAMES[r.id])],product[0].assessment.checks.map((c,i)=>[esc(c.label),...product.map(r=>state(r.assessment.checks[i]))]))+'<p class="muted">Runs A, B and C used nano and mini models. Run D used nano for every role. Four runs show that the result varies; they are too few to estimate how often.</p>'+product.map(trace).join('')+'</section>\n'
 +'<section class="card"><h2>What changed in the product</h2><ul><li><b>A rule before the next agent.</b> If the source sentence only allows something, the item is blocked, whatever the model says.</li><li><b>A visible result.</b> Every live run is compared with the known answer, and a failure names the sentence and the reason.</li><li><b>Requirements that can be checked.</b> Each one needs pass/fail criteria, including its exceptions.</li><li><b>Real test stubs.</b> Each requirement needs a positive and a negative test with a starting state, an action and an expected result.</li></ul></section>\n'+repeated
 +'<section class="card"><h2>A run that passed: conflicting evidence</h2><p>A deadline was extended, but only if both parties signed. The agents found that one signature was missing and questioned the extension without deciding the dispute.</p><h3>The source</h3>'+sources('litigation')+table(['Check','Result'],lit.assessment.checks.map(c=>[esc(c.label),state(c)]))+trace(lit)+'</section>\n'
 +'<section class="card"><h2>Limits</h2><p>The examples are fictional and short. The checks look for defined errors by wording and source, so they cannot judge every interpretation. '+(repeated?'':'The new prompts have not been measured in repeated runs yet. ')+'Costs are estimates from reported tokens, not invoices. A person still has to review the result.</p><p>New runs are limited to the site owner, because each one costs money. <a class="link" href="'+lab+'">Live AI Lab</a> · <a class="link" href="https://github.com/MarKFigueiredo/ai-product-intelligence-suite/blob/main/web/server/ai-runtime.mjs">Code of the agents and checks</a></p></section></main></body></html>\n';
}
if(process.argv[1]?.endsWith('live-runs-page.mjs')){
 const check=process.argv.includes('--check');
 for(const edition of ['public','private']){const file=at('../'+edition+'/product/live-runs/index.html'),html=page(edition);
  if(check){if(!fs.existsSync(file)||fs.readFileSync(file,'utf8')!==html){console.error('Stale recorded-runs page; run node web/server/live-runs-page.mjs');process.exit(1)}}
  else{fs.mkdirSync(at('../'+edition+'/product/live-runs/'),{recursive:true});fs.writeFileSync(file,html)}}
 console.log(check?'Recorded-runs page verified':'Recorded-runs page generated');
}
