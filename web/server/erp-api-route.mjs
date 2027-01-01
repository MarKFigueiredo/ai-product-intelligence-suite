import {runAgent,TASKS,MODELS} from './agent.mjs';
// Called only after host authentication, same-origin validation, bounded JSON parsing and configured-secret check.
export async function executeErpAgent(data,env,{reserve,saveRun,fetcher=fetch}){
 if(!data||Object.keys(data).sort().join(',')!=='consent,model,task'||data.consent!==true||!Object.hasOwn(TASKS,data.task)||!Object.hasOwn(MODELS,data.model))return {status:400,body:{error:'fixed_task_model_and_consent_required'}};
 let quota;try{quota=await reserve(env.DB)}catch{return {status:503,body:{error:'quota_unavailable'}}}
 if(!quota)return {status:429,body:{error:'quota_exhausted'}};
 // Same shared reservation as other paid AI routes; no automatic retries or refund.
 let report;try{report=await runAgent({task:data.task,model:data.model,key:env.OPENAI_API_KEY,fetcher})}catch{return {status:502,body:{error:'agent_failed'}}}
 let history_saved=true;
 try{await saveRun(env.DB,{fixture:'erp-'+data.task,profile:data.model,prompt_version:report.version,complete:report.complete,retries:0,stages:[],total_stage_latency_ms:report.latency_ms,estimated_total_usd:report.estimated_usd,assessment:{version:'erp-tool-routing-v1',passed:report.passed,checks:report.checks.map(c=>({id:c.name,passed:c.passed}))}})}catch{history_saved=false}
 return {status:200,body:{...report,history_saved,quota:{runs:quota.runs,day_runs:quota.day_runs}}};
}
