import {readFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import {TASKS,MODELS} from './agent.mjs';

export function compareAgentRuns(runs){
 const seen=new Set(),pairs=new Map();
 for(const r of runs){
  if(!Object.values(MODELS).includes(r?.model)||!Object.hasOwn(TASKS,r?.task)||typeof r.version!=='string'||!Array.isArray(r.checks)||typeof r.passed!=='boolean'||!Number.isFinite(r.latency_ms)||r.latency_ms<0||!(r.estimated_usd===null||Number.isFinite(r.estimated_usd)&&r.estimated_usd>=0))throw Error('Invalid run export');
  const key=JSON.stringify([r.version,r.task,r.model]);
  if(seen.has(key))throw Error('Duplicate model/task/version: select one run explicitly');
  seen.add(key);
  const pairKey=JSON.stringify([r.version,r.task]);
  if(!pairs.has(pairKey))pairs.set(pairKey,{version:r.version,task:r.task});
  const row=pairs.get(pairKey);row[r.model===MODELS.nano?'nano':'mini']=r;
 }
 const grouped=[...pairs.values()],paired=grouped.filter(p=>p.nano&&p.mini);
 const measure=rs=>({count:rs.length,passed:rs.filter(r=>r.passed).length,pass_rate:rs.length?rs.filter(r=>r.passed).length/rs.length:null,mean_latency_ms:rs.length?rs.reduce((s,r)=>s+r.latency_ms,0)/rs.length:null,estimated_cost_usd:rs.length&&rs.every(r=>r.estimated_usd!==null)?rs.reduce((s,r)=>s+r.estimated_usd,0):null});
 return {schema:'erp-paired-comparison-v1',scope:'Matched task and agent version only; automated tool checks, not independent semantic adjudication.',pairs:paired.length,unpaired:grouped.filter(p=>!p.nano||!p.mini).map(({version,task,nano,mini})=>({version,task,missing:nano?'mini':'nano'})),nano:measure(paired.map(p=>p.nano)),mini:measure(paired.map(p=>p.mini)),outcomes:{both_pass:paired.filter(p=>p.nano.passed&&p.mini.passed).length,nano_only:paired.filter(p=>p.nano.passed&&!p.mini.passed).length,mini_only:paired.filter(p=>!p.nano.passed&&p.mini.passed).length,both_fail:paired.filter(p=>!p.nano.passed&&!p.mini.passed).length}};
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
 const files=process.argv.slice(2);if(!files.length)throw Error('Usage: node src/compare-agent-runs.mjs export1.json export2.json ...');
 console.log(JSON.stringify(compareAgentRuns(await Promise.all(files.map(async f=>JSON.parse(await readFile(f,'utf8'))))),null,2));
}
