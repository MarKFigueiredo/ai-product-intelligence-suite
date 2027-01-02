/** One-call, server-only token acquisition. No client-supplied OAuth URL or scope. */
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const validToken=t=>typeof t==='string'&&t.length>=8&&t.length<=16384&&!/[\s\x00-\x1f]/.test(t);
const validSecret=t=>typeof t==='string'&&t.length>=8&&t.length<=4096;
export function authPlan(id,env,config,now=Date.now(),credentialName){
 const mode=config?.auth_mode||'bearer';
 if(mode==='bearer'){
  const name=credentialName??{ 'sage-x3':'ERP_X3_TOKEN','sage-intacct':'ERP_INTACCT_TOKEN','business-central':'ERP_BC_TOKEN','dynamics-finance':'ERP_D365_TOKEN','sap-s4':'ERP_SAP_TOKEN',netsuite:'ERP_NETSUITE_TOKEN','oracle-fusion':'ERP_FUSION_TOKEN'}[id];
  const token=env[name];if(!validToken(token))throw Error('missing_or_invalid_token');
  const expiry=env[name+'_EXPIRES_AT'];if(expiry!==undefined&&(!Number.isFinite(Date.parse(expiry))||Date.parse(expiry)<=now+60000))throw Error('token_expired_or_near_expiry');
  return {mode,token,expiry_known:expiry!==undefined};
 }
 if(mode==='entra_client_credentials'&&id==='business-central'){
  if(!UUID.test(config.tenant_id||'')||!UUID.test(env.ERP_BC_CLIENT_ID||'')||!validSecret(env.ERP_BC_CLIENT_SECRET))throw Error('oauth_configuration_incomplete');
  return {mode,url:'https://login.microsoftonline.com/'+config.tenant_id+'/oauth2/v2.0/token',body:new URLSearchParams({grant_type:'client_credentials',client_id:env.ERP_BC_CLIENT_ID,client_secret:env.ERP_BC_CLIENT_SECRET,scope:'https://api.businesscentral.dynamics.com/.default'}).toString()};
 }
 throw Error('unsupported_auth_mode');
}
export async function acquireAccessToken(p,fetcher=fetch){
 if(p.mode==='bearer')return p.token;
 let r;try{r=await fetcher(p.url,{method:'POST',headers:{'content-type':'application/x-www-form-urlencoded',accept:'application/json'},body:p.body,redirect:'error',signal:AbortSignal.timeout(10000)});}catch{throw Error('oauth_unreachable')}
 if(!r.ok)throw Error('oauth_http_'+r.status);
 if(!r.headers.get('content-type')?.toLowerCase().includes('json'))throw Error('oauth_non_json');
 let d;try{const reader=r.body.getReader(),decoder=new TextDecoder();let n=0,s='';while(true){const {done,value}=await reader.read();if(done)break;n+=value.byteLength;if(n>32768){await reader.cancel();throw Error();}s+=decoder.decode(value,{stream:true});}d=JSON.parse(s+decoder.decode());}catch{throw Error('oauth_invalid_response')}
 if(!validToken(d.access_token)||String(d.token_type).toLowerCase()!=='bearer'||!Number.isFinite(Number(d.expires_in))||Number(d.expires_in)<60||Number(d.expires_in)>86400)throw Error('oauth_invalid_response');
 return d.access_token;
}
