import {connectionStatuses,readConnector,readIntacctDomain} from './connectors.mjs';
import {normalizeEvidence,reviewEvidence} from './evidence.mjs';
const json=(value,status=200)=>Response.json(value,{status,headers:{'cache-control':'no-store','x-content-type-options':'nosniff'}});
export function createConnectorApi(fetcher=fetch){
 return async function(req,env){
  const u=new URL(req.url),subject=req.headers.get('oai-authenticated-user-id'),email=req.headers.get('oai-authenticated-user-email');
  if(!subject||!env.AI_ALLOWED_EMAIL||email?.trim().toLowerCase()!==env.AI_ALLOWED_EMAIL.trim().toLowerCase())return json({error:'authorized_owner_required',signed_in:!!subject},403);
  const principal={subject,tenant:env.ERP_HOSTED_TENANT||'not-configured',role:'connector_reader'};
  if(u.pathname==='/api/erp/status'&&req.method==='GET')return json({connections:connectionStatuses(env,principal),enabled:env.ERP_CONNECTORS_ENABLED==='true',vendor_demo_available:true});
  if(u.pathname!=='/api/erp/probe'||req.method!=='POST')return json({error:'method_or_route'},405);
  if(req.headers.get('origin')!==u.origin||!req.headers.get('content-type')?.startsWith('application/json'))return json({error:'same_origin_required'},403);
  let body='';try{const reader=req.body.getReader(),decoder=new TextDecoder();let n=0;while(true){const {done,value}=await reader.read();if(done)break;n+=value.byteLength;if(n>256){await reader.cancel();return json({error:'body_too_large'},413)}body+=decoder.decode(value,{stream:true})}body+=decoder.decode();}catch{return json({error:'invalid_body'},400)}
  let data;try{data=JSON.parse(body)}catch{return json({error:'invalid_json'},400)}
  if(!data||Object.keys(data).sort().join(',')!=='connector,consent,mode'||data.consent!==true||!['configured','vendor-demo','intacct-ar','intacct-ap','intacct-gl'].includes(data.mode))return json({error:'consent_and_connector_required'},400);
  if(data.mode.startsWith('intacct-')&&data.connector!=='sage-intacct')return json({error:'connector_domain_mismatch'},400);
  if(data.mode!=='vendor-demo'&&env.ERP_CONNECTORS_ENABLED!=='true')return json({error:'configured_reads_disabled'},503);
  // No raw records, customer identifiers, auth tokens, URLs or provider errors are returned to the browser.
  try{if(data.mode.startsWith('intacct-')){const r=await readIntacctDomain({domain:data.mode.slice(8),env,principal,fetcher});return json({connector:r.connector,domain:r.domain,mode:data.mode,count:r.count,latency_ms:r.latency_ms,status:'provider_read_verified',write_enabled:false,records_returned:false});}const r=await readConnector({id:data.connector,env,principal,mode:data.mode,fetcher});const review=r.source==='provider_read'?reviewEvidence(normalizeEvidence(r)):null;return json({evidence_review:review?{version:review.version,review_count:review.review_count,findings_count:review.findings.length,decision:review.decision}:null,connector:r.connector,mode:r.mode,operation:r.operation,count:r.count,latency_ms:r.latency_ms,status:r.source==='vendor_schema_probe'?'vendor_schema_verified':'provider_read_verified',write_enabled:false,records_returned:false})}
  catch(e){return json({connector:data.connector,error:String(e.message).slice(0,100),status:'not_verified'},502)}
 };
}
export const connectorApi=createConnectorApi();
