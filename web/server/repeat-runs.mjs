/** Repeat one fixed fixture and measure how often each known-answer check passes. Billable: needs explicit consent. */
import fs from 'node:fs';
import {pathToFileURL} from 'node:url';
import {runFixture,CHECKS_VERSION} from './ai-runtime.mjs';
export const MAX_RUNS=20;
export function summarise(fixture,profile,results){
 const checks=new Map();
 for(const r of results)for(const c of r.assessment.checks){
  const row=checks.get(c.id)||{id:c.id,role:c.role,label:c.label,passed:0,failed:0,not_run:0,contained:0};
  row[c.passed===null?'not_run':c.passed?'passed':'failed']++;
  if(c.failures.length&&c.failures.every(f=>f.contained))row.contained++;
  checks.set(c.id,row);
 }
 const costs=results.map(r=>r.estimated_total_usd);
 return {schema:1,checks_version:CHECKS_VERSION,fixture,profile,runs:results.length,all_checks_passed:results.filter(r=>r.complete&&r.assessment.passed).length,
  incomplete:results.filter(r=>!r.complete).length,models:[...new Set(results.flatMap(r=>r.stages.map(s=>s.model).filter(Boolean)))].sort(),
  estimated_usd:costs.every(x=>typeof x==='number')?Number(costs.reduce((a,b)=>a+b,0).toFixed(6)):null,checks:[...checks.values()]};
}
export async function repeat(fixture,runs,key,{profile='evidence',fetcher=fetch}={}){
 if(!Number.isInteger(runs)||runs<2||runs>MAX_RUNS)throw Error('Runs must be between 2 and '+MAX_RUNS);
 const results=[];for(let i=0;i<runs;i++)results.push(await runFixture(fixture,key,fetcher,profile));
 return {date:new Date().toISOString().slice(0,10),...summarise(fixture,profile,results),results};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const arg=name=>{const i=process.argv.indexOf('--'+name);return i<0?undefined:process.argv[i+1]};
 const key=process.env.OPENAI_API_KEY,fixture=arg('fixture')||'product',runs=Number(arg('runs')||10),output=arg('output');
 if(!key||!output||!process.argv.includes('--send-fictional-benchmark')){console.error('Needs OPENAI_API_KEY, --output FILE and --send-fictional-benchmark. Calls are billable and outside the site quota.');process.exit(2)}
 const report=await repeat(fixture,runs,key,{profile:arg('profile')||'evidence'});
 fs.writeFileSync(output,JSON.stringify(report,null,1)+'\n',{flag:'wx'});
 console.log(report.all_checks_passed+' of '+report.runs+' runs passed every check. Estimated cost $'+report.estimated_usd+'.');
}
