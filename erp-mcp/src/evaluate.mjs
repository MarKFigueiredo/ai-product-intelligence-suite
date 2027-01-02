/** Run the agent tasks with real models and write every result, failures included.
 *
 * OPENAI_API_KEY=... npm run evaluate -- --group harder --models nano,mini --repeat 3 --max-usd 0.50 --out results/2027-01-03
 *
 * It calls a paid service with your key. It sends only the fictional tasks and data.
 */
import {mkdir,writeFile,appendFile,access} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import {runAgent,TASKS,MODELS,groupOf} from './agent.mjs';
const HARDER=['everyday','two_step','refusal'];
export const tasksIn=group=>Object.entries(TASKS).filter(([,t])=>group==='harder'?HARDER.includes(groupOf(t)):groupOf(t)===group).map(([id])=>id);
export function summarise(runs){
 const row=list=>({runs:list.length,passed:list.filter(r=>r.passed).length,tasks:new Set(list.map(r=>r.task)).size,always_passed:[...new Set(list.map(r=>r.task))].filter(t=>list.filter(r=>r.task===t).every(r=>r.passed)).length,estimated_usd:list.every(r=>r.estimated_usd!==null)?list.reduce((s,r)=>s+r.estimated_usd,0):null,mean_latency_ms:list.length?Math.round(list.reduce((s,r)=>s+r.latency_ms,0)/list.length):null});
 const by=key=>Object.fromEntries([...new Set(runs.map(key))].map(k=>[k,row(runs.filter(r=>key(r)===k))]));
 return {agent:[...new Set(runs.map(r=>r.version))],corpus:[...new Set(runs.map(r=>r.corpus_version))],all:row(runs),by_model:by(r=>r.model),by_model_and_group:by(r=>r.model+' · '+r.group),failures:runs.filter(r=>!r.passed).map(r=>({task:r.task,model:r.model,status:r.status,failed:r.checks.filter(c=>!c.passed).map(c=>c.name)})),note:'Fictional data. Fixed rules score the calls. A person must still read the answers.'};
}
/** An unknown cost counts as five cents, so that a broken response cannot hide spending. */
export async function evaluate({tasks,models,repeat,maxUsd,key,run=runAgent,onRun=async()=>{}}){
 const runs=[];let spent=0,broken=0;
 for(let round=1;round<=repeat;round++)for(const task of tasks)for(const model of models){
  if(spent>=maxUsd)return {runs,spent,stopped:true};
  const report={...await run({task,model,key}),round};runs.push(report);spent+=report.estimated_usd??.05;await onRun(report);
  // A refused key, or three provider errors in a row, means that the setup is wrong, not the model.
  broken=/^provider_/.test(report.status)?broken+1:0;
  if(broken>=3||/^provider_http_(401|403|429)$/.test(report.status))return {runs,spent,stopped:true};
 }
 return {runs,spent,stopped:false};
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
 const option=(name,fallback)=>{const i=process.argv.indexOf('--'+name);return i<0?fallback:process.argv[i+1]};
 const key=process.env.OPENAI_API_KEY,group=option('group','harder'),tasks=tasksIn(group),models=option('models','nano').split(','),repeat=Number(option('repeat','1')),maxUsd=Number(option('max-usd','0.25')),out=option('out');
 if(!key)throw Error('Set OPENAI_API_KEY in the environment.');
 if(!out||!tasks.length||!models.every(m=>Object.hasOwn(MODELS,m))||!Number.isInteger(repeat)||repeat<1||repeat>10||!(maxUsd>0&&maxUsd<=5))throw Error('Use --out FOLDER --group harder|everyday|two_step|refusal|baseline --models nano,mini --repeat 1-10 --max-usd up to 5');
 if(await access(out+'/runs.jsonl').then(()=>true,()=>false))throw Error('This folder already has results. Choose a new one, so that no run is lost.');
 await mkdir(out,{recursive:true});
 const {runs,spent,stopped}=await evaluate({tasks,models,repeat,maxUsd,key,onRun:async r=>{await appendFile(out+'/runs.jsonl',JSON.stringify(r)+'\n');console.log((r.passed?'pass ':'FAIL ')+r.task+' · '+r.model+(r.passed?'':' · '+r.status));}});
 const report={...summarise(runs),planned_runs:tasks.length*models.length*repeat,stopped_early:stopped};
 await writeFile(out+'/summary.json',JSON.stringify(report,null,2)+'\n');
 console.log(report.all.passed+' of '+report.all.runs+' runs passed. About $'+spent.toFixed(4)+'.'+(stopped?' Stopped before the end.':''));
}
