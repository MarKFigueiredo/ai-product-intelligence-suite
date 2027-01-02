import {authPlan,acquireAccessToken} from './oauth.mjs';
/** Read-only provider gateway. The browser never supplies hosts, tokens, query text or tenant scope. */
const profiles=[
 {id:'sage-x3',name:'Sage X3',priority:'P0',protocol:'GraphQL · connected application',scope:'X3 folder / endpoint',operation:'List business-partner codes',token:'ERP_X3_TOKEN',docs:'https://developer.sage.com/x3/docs/latest/guides/graphql/guides/how-to',sample:'query { xtremX3MasterData { businessPartner { query(first: 5) { edges { node { code isActive } } } } } }',setup:['Create a Sage connected application and a dedicated restricted integration user.','Authorize the exact X3 folder, obtain a short-lived access token, and copy the approved regional service URL.','Configure the folder header and run the bounded business-partner read.']},
 {id:'sage-intacct',name:'Sage Intacct',priority:'P0',protocol:'REST v1 · OAuth 2.0',scope:'Authorized company / entity',operation:'Get an AR invoice by configured key',token:'ERP_INTACCT_TOKEN',docs:'https://developer.sage.com/intacct/apis/intacct/1/intacct-openapi/groups/accounts-receivable/groups/invoices/tags/accounts_receivable_invoices',sample:'GET /ia/api/v1/objects/accounts-receivable/invoice/{key}',setup:['Register an API application and authorize the company/entity with minimum read permission.','Obtain an OAuth access token through the supported grant.','Configure a known sandbox invoice key; do not use a production invoice to test.']},
 {id:'business-central',name:'Microsoft Dynamics 365 Business Central',priority:'P0',protocol:'REST API v2.0 · Microsoft Entra',scope:'Tenant / environment / company UUID',operation:'Get a sales invoice',token:'ERP_BC_TOKEN',docs:'https://learn.microsoft.com/en-us/dynamics365/business-central/dev-itpro/api-reference/v2.0/resources/dynamics_salesinvoice',sample:'GET /v2.0/{tenant}/{environment}/api/v2.0/companies({company})/salesInvoices({id})',setup:['Register an Entra application and grant only the needed Business Central permission set.','Choose the sandbox environment and exact company ID.','Configure a known invoice GUID and an API access token.']},
 {id:'dynamics-finance',name:'Microsoft Dynamics 365 Finance & Operations',priority:'P1',protocol:'OData · Microsoft Entra',scope:'Environment / legal entity',operation:'List bounded customer account identifiers',token:'ERP_D365_TOKEN',docs:'https://learn.microsoft.com/en-us/dynamics365/fin-ops-core/dev-itpro/data-entities/odata',sample:'GET /data/CustomersV3?$top=5&$filter=dataAreaId eq …',setup:['Register an integration user with a read-only role in the target legal entity.','Confirm CustomersV3 and dataAreaId in the environment metadata.','Configure the environment host and company code.']},
 {id:'sap-s4',name:'SAP S/4HANA',priority:'P1',protocol:'OData v2 · communication arrangement',scope:'Communication user / authorized company',operation:'List billing document headers',token:'ERP_SAP_TOKEN',docs:'https://help.sap.com/docs/SAP_S4HANA_CLOUD/03c04db2a7434731b7fe21dca77440da/fe6f3eda2f914d81b512493fd79e9769.html',sample:'GET /sap/opu/odata/sap/API_BILLING_DOCUMENT_SRV/A_BillingDocument?$top=5',setup:['Enable the billing-document communication scenario in a test tenant.','Assign a read-restricted communication identity and obtain an OAuth token.','Set the tenant host and company code; verify the OData metadata.']},
 {id:'netsuite',name:'Oracle NetSuite',priority:'P1',protocol:'SuiteTalk REST Record v1 · OAuth 2.0',scope:'Account / role / subsidiary',operation:'Get an invoice by internal ID',token:'ERP_NETSUITE_TOKEN',docs:'https://docs.oracle.com/en/cloud/saas/netsuite/ns-online-help/section_0210111448.html',sample:'GET /services/rest/record/v1/invoice/{id}',setup:['Enable REST web services and authorize a sandbox OAuth integration.','Use a role restricted to the target subsidiary and invoices.','Configure the account-specific SuiteTalk host and known internal invoice ID.']},
 {id:'oracle-fusion',name:'Oracle Fusion Cloud ERP',priority:'P1',protocol:'Financials REST · OAuth bearer',scope:'Tenant / authorized business unit',operation:'Get a receivables invoice by transaction ID',token:'ERP_FUSION_TOKEN',docs:'https://docs.oracle.com/en/cloud/saas/financials/farfa/api-receivables-invoices.html',sample:'GET /fscmRestApi/resources/11.13.18.05/receivablesInvoices/{id}',setup:['Configure a restricted integration identity in a test pod.','Limit access to the authorized business unit and AR resource.','Configure a known customer transaction ID and an accepted bearer token.']},
 {id:'quickbooks-online',name:'QuickBooks Online',priority:'P0',protocol:'Accounting API v3 · OAuth bearer',scope:'Intuit sandbox / configured company realm',operation:'Get one sales invoice',token:'ERP_QBO_TOKEN',docs:'https://developer.intuit.com/docs/api/accounting/invoice',sample:'GET /v3/company/{realmId}/invoice/{invoiceId}',setup:['Authorize an Intuit sandbox company.','Configure its realm and a known invoice ID.','Supply an externally obtained access token.']},
 {id:'acumatica',name:'Acumatica',priority:'P0',local_only:true,protocol:'Contract-based REST · OAuth bearer',scope:'Approved test instance / role / company',operation:'Get one sales order by GUID',token:'ERP_ACUMATICA_TOKEN',docs:'https://www.acumatica.com/blog/acumatica-web-services-rest-api-odata-and-integration-best-practices/',sample:'GET /entity/{endpoint}/{version}/SalesOrder/{guid}',setup:['Approve the exact HTTPS test instance.','Confirm the SalesOrder contract, endpoint name and version.','Set a company-restricted token and a known order GUID.']},
 {id:'xero',name:'Xero',priority:'P0',protocol:'Accounting API · OAuth bearer',scope:'Authorized Xero organisation UUID',operation:'Get one accounts-receivable invoice',token:'ERP_XERO_TOKEN',docs:'https://developer.xero.com/documentation/api/accounting/invoices',sample:'GET /api.xro/2.0/Invoices/{invoiceId}',setup:['Authorize a test organisation with invoice read access.','Set the organization UUID and a known sales invoice UUID.','Supply its OAuth access token.']},
 {id:'primavera-v10',name:'Cegid Primavera ERP v10',priority:'P0',local_only:true,protocol:'On-premises Web API · bearer',scope:'Approved installation / company-scoped token',operation:'Read one customer code',token:'ERP_PRIMAVERA_TOKEN',docs:'https://developers.ila.cegid.com/v10/recursos/web-api/article/swagger-na-web-api/',sample:'GET /WebApi/Base/Clientes/Edita/{cliente}',setup:['Approve the exact HTTPS test origin.','Confirm the Clientes Edita GET route in the installation Swagger.','Supply a company-scoped token and a known test customer code.']},
 {id:'cargowise',name:'CargoWise (WiseTech Global)',priority:'P0',local_only:true,protocol:'eAdaptor Next export · customer-managed HTTPS gateway',scope:'Approved export gateway / company',operation:'Fetch one exported transaction header',token:'ERP_CARGOWISE_GATEWAY_TOKEN',docs:'https://www.cargowise.com/cargowise-mega-features/',sample:'GET /v1/companies/{company}/transactions/{reference} (gateway contract)',setup:['Set up an authorized outbound eAdaptor Next export in a test environment.','Map the exported header to the gateway contract in the setup guide.','Approve the HTTPS gateway and configure one company and reference.']}
];
export const CONNECTORS=Object.freeze(profiles.map(p=>Object.freeze({...p})));
const LOCAL_ORIGINS={'acumatica':'ERP_ACUMATICA_ORIGIN','primavera-v10':'ERP_PRIMAVERA_ORIGIN',cargowise:'ERP_CARGOWISE_GATEWAY_ORIGIN'};
const byId=id=>CONNECTORS.find(p=>p.id===id);
export const DEMO_URL='https://api-devna.dev-sagex3.com/demo/service/X3CLOUDV2_SEED/api';
const X3_QUERY=profiles[0].sample;
const MAX_BYTES=256000;
const own=(o,k)=>Object.hasOwn(o,k);
const safe=(v,pattern=/^[A-Za-z0-9_-]{1,80}$/)=>{if(typeof v!=='string'||!pattern.test(v))throw Error('invalid_configuration');return v;};
const uuid=v=>safe(v,/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i);
const digits=v=>safe(v,/^[0-9]{1,24}$/);
const tokenValue=v=>{if(typeof v!=='string'||v.length<8||v.length>16384||/[\s\x00-\x1f]/.test(v))throw Error('missing_or_invalid_token');return v;};
const suffix=(h,s)=>h.endsWith('.'+s)&&h.length>s.length+1;
function origin(v,check){let u;try{u=new URL(v)}catch{throw Error('invalid_endpoint')};if(u.protocol!=='https:'||u.username||u.password||u.port||u.search||u.hash||!check(u.hostname)||u.pathname!=='/')throw Error('invalid_endpoint');return u.origin;}
function x3Endpoint(v){let u;try{u=new URL(v)}catch{throw Error('invalid_endpoint')};if(u.protocol!=='https:'||u.username||u.password||u.port||u.search||u.hash||!(suffix(u.hostname,'sagex3.com')||suffix(u.hostname,'dev-sagex3.com')||suffix(u.hostname,'sagex3.com')||/^api-[a-z0-9-]+\.sagex3\.com$/.test(u.hostname)||/^api\.[a-z0-9-]+-sagex3\.com$/.test(u.hostname))||!/^\/v1\/service\/[A-Za-z0-9_-]+\/(api|graphQL)$/.test(u.pathname))throw Error('invalid_endpoint');return u.href;}
const q=(base,path,params={})=>{const u=new URL(path,base);for(const [k,v] of Object.entries(params))u.searchParams.set(k,v);return u.href;};
function plan(id,c,token,{demo=false}={}){
 const p=byId(id);if(!p)throw Error('unknown_connector');
 if(demo){if(id!=='sage-x3')throw Error('demo_not_available');return {url:DEMO_URL,method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({query:"query { __typename }",variables:null})};}
 if(!c||Object.getPrototypeOf(c)!==Object.prototype||c.enabled!==true)throw Error('connector_not_configured');
 const headers={authorization:'Bearer '+tokenValue(token),accept:'application/json'};
 let url;
 switch(id){
 case 'sage-x3':return {url:x3Endpoint(c.endpoint),method:'POST',headers:{...headers,'x-xtrem-endpoint':safe(c.folder),'content-type':'application/json'},body:JSON.stringify({query:X3_QUERY,variables:null})};
 case 'sage-intacct':url='https://api.intacct.com/ia/api/v1/objects/accounts-receivable/invoice/'+digits(c.record_id);break;
 case 'business-central':url=q('https://api.businesscentral.dynamics.com','/v2.0/'+uuid(c.tenant_id)+'/'+safe(c.environment)+'/api/v2.0/companies('+uuid(c.company_id)+')/salesInvoices('+uuid(c.record_id)+')',{'$select':'id,number,invoiceDate,dueDate,currencyCode,totalAmountIncludingTax,status'});break;
 case 'dynamics-finance':url=q(origin(c.origin,h=>suffix(h,'operations.dynamics.com')),'/data/CustomersV3',{'$top':'5','$select':'CustomerAccount,dataAreaId','$filter':"dataAreaId eq '"+safe(c.company_code)+"'"});break;
 case 'sap-s4':url=q(origin(c.origin,h=>suffix(h,'s4hana.cloud.sap')||suffix(h,'s4hana.ondemand.com')),'/sap/opu/odata/sap/API_BILLING_DOCUMENT_SRV/A_BillingDocument',{'$top':'5','$select':'BillingDocument,CompanyCode,TransactionCurrency,TotalNetAmount','$filter':"CompanyCode eq '"+safe(c.company_code)+"'",'$format':'json'});break;
 case 'netsuite':url=q(origin(c.origin,h=>suffix(h,'suitetalk.api.netsuite.com')),'/services/rest/record/v1/invoice/'+digits(c.record_id));break;
 case 'oracle-fusion':url=q(origin(c.origin,h=>suffix(h,'oraclecloud.com')),'/fscmRestApi/resources/11.13.18.05/receivablesInvoices/'+digits(c.record_id),{fields:'CustomerTransactionId,TransactionNumber,TransactionDate,InvoiceCurrencyCode,InvoiceStatus',onlyData:'true'});break;
 case 'quickbooks-online':url='https://sandbox-quickbooks.api.intuit.com/v3/company/'+digits(c.realm_id)+'/invoice/'+digits(c.record_id);break;
 case 'acumatica':url=q(c.origin,'/entity/'+safe(c.endpoint_name)+'/'+safe(c.endpoint_version,/^\d{2}\.\d{3}\.\d{3}$/)+'/SalesOrder/'+uuid(c.record_id),{'$select':'OrderNbr,Status,CurrencyID,OrderTotal'});break;
 case 'xero':url='https://api.xero.com/api.xro/2.0/Invoices/'+uuid(c.record_id);headers['xero-tenant-id']=uuid(c.tenant_id);break;
 case 'primavera-v10':url=q(c.origin,'/WebApi/Base/Clientes/Edita/'+safe(c.record_id));break;
 case 'cargowise':url=q(c.origin,'/v1/companies/'+safe(c.company_code)+'/transactions/'+safe(c.record_id));break;
 }
 return {url,method:'GET',headers};
}
const path=(o,keys)=>keys.split('.').reduce((a,k)=>a&&typeof a==='object'&&own(a,k)?a[k]:undefined,o);
const scalar=v=>typeof v==='string'&&v.length<=200?v:typeof v==='number'&&Number.isFinite(v)||typeof v==='boolean'?v:null;
// Projection deliberately omits names, addresses, contact data and raw vendor responses. Amount semantics are never conflated.
const maps={
 'sage-x3':{id:'code',active:'isActive'},
 'sage-intacct':{id:'key',number:'invoiceNumber',date:'invoiceDate',due_date:'dueDate',currency:'currency.txnCurrency',status:'state'},
 'business-central':{id:'id',number:'number',date:'invoiceDate',due_date:'dueDate',currency:'currencyCode',gross_amount:'totalAmountIncludingTax',status:'status'},
 'dynamics-finance':{id:'CustomerAccount',company:'dataAreaId'},
 'sap-s4':{id:'BillingDocument',company:'CompanyCode',currency:'TransactionCurrency',net_amount:'TotalNetAmount'},
 'netsuite':{id:'id',number:'tranId',date:'tranDate',gross_amount:'total',status:'status.refName',currency_reference:'currency.refName'},
 'oracle-fusion':{id:'CustomerTransactionId',number:'TransactionNumber',date:'TransactionDate',currency:'InvoiceCurrencyCode',status:'InvoiceStatus'},
 'quickbooks-online':{id:'Id',number:'DocNumber',date:'TxnDate',due_date:'DueDate',currency:'CurrencyRef.value',gross_amount:'TotalAmt'},
 'acumatica':{id:'id',number:'OrderNbr.value',currency:'CurrencyID.value',gross_amount:'OrderTotal.value',status:'Status.value'},
 'xero':{id:'InvoiceID',number:'InvoiceNumber',currency:'CurrencyCode',gross_amount:'Total',status:'Status'},
 'primavera-v10':{id:'Cliente'},
 'cargowise':{id:'reference',number:'document_number',company:'company',date:'document_date',currency:'currency',gross_amount:'gross_amount',status:'status'}
};
const singleRecord=new Set(['sage-intacct','business-central','netsuite','oracle-fusion','quickbooks-online','acumatica','xero','primavera-v10','cargowise']);
function extract(id,d,c){
 if(!d||typeof d!=='object'||Array.isArray(d))throw Error('unexpected_response_shape');
 let rows;
 if(id==='sage-x3'){if(d.errors?.length)throw Error('provider_graphql_error');rows=path(d,'data.xtremX3MasterData.businessPartner.query.edges');if(!Array.isArray(rows))throw Error('unexpected_response_shape');rows=rows.map(e=>e.node);}
 else if(id==='sage-intacct'){if(d['ia::meta']?.totalError>0)throw Error('provider_application_error');const v=d['ia::result'];rows=Array.isArray(v)?v:[v];}
 else if(id==='sap-s4')rows=path(d,'d.results');
 else if(id==='dynamics-finance')rows=d.value;
 else if(id==='quickbooks-online'){if(d.Fault)throw Error('provider_application_error');rows=[d.Invoice];}
 else if(id==='xero'){rows=d.Invoices;if(!Array.isArray(rows)||rows.some(r=>r?.Type!=='ACCREC'))throw Error('unexpected_response_shape');}
 else rows=[d];
 if(!Array.isArray(rows)||rows.length>20||(singleRecord.has(id)&&rows.length!==1))throw Error('unexpected_response_shape');
 const projected=rows.map(r=>{if(!r||typeof r!=='object'||Array.isArray(r))throw Error('unexpected_response_shape');const x=Object.fromEntries(Object.entries(maps[id]).map(([k,v])=>[k,scalar(path(r,v))]));if(x.id===null||x.id==='')throw Error('missing_record_identifier');if(c?.company_code&&x.company!==c.company_code)throw Error('scope_mismatch');if(c?.record_id&&singleRecord.has(id)&&String(x.id).toLowerCase()!==String(c.record_id).toLowerCase())throw Error('record_scope_mismatch');return x;});
 return projected;
}
async function boundedJSON(res){
 if(!res.ok)throw Error('provider_http_'+res.status);
 if(!res.headers.get('content-type')?.toLowerCase().includes('json'))throw Error('provider_non_json');
 const reader=res.body?.getReader();if(!reader)throw Error('provider_empty');
 const decoder=new TextDecoder();let raw='',size=0;try{while(true){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>MAX_BYTES){await reader.cancel();throw Error('provider_response_too_large')}raw+=decoder.decode(value,{stream:true});}raw+=decoder.decode();return JSON.parse(raw);}catch(e){if(e.message==='provider_response_too_large')throw e;throw Error('provider_invalid_json');}
}
export function catalog(){return CONNECTORS.map(({token,...p})=>({...p,credential_name:token,connection_state:'not_configured',write_enabled:false}));}
export function configFromEnv(env,id,principal){
 const p=byId(id);if(!p)throw Error('unknown_connector');
 if(!principal||typeof principal.subject!=='string'||!principal.subject||principal.role!=='connector_reader'||typeof principal.tenant!=='string'||!principal.tenant)throw Error('scope_denied');
 let config;try{config=JSON.parse(env.ERP_CONNECTIONS_JSON||'{}')}catch{throw Error('invalid_configuration')}
 if(!config||typeof config!=='object'||Array.isArray(config)||!own(config,id))throw Error('connector_not_configured');
 const c=config[id];
 if(c?.tenant!==principal.tenant)throw Error('scope_denied');
 if(p.local_only){
  if(principal.surface!=='local')throw Error('local_connector_required');
  const approved=origin(env[LOCAL_ORIGINS[id]],h=>/^(?:[a-z][a-z0-9-]*\.)+[a-z][a-z0-9-]*$/i.test(h));
  if(c.origin!==approved)throw Error('invalid_endpoint');
 }
 return {config:c,token:env[p.token]};
}
export async function readConnector({id,env={},principal,mode='configured',fetcher=fetch}){
 const demo=mode==='vendor-demo';
 if(!demo&&mode!=='configured')throw Error('invalid_mode');
 if(demo&&(!principal?.subject||principal.role!=='connector_reader'))throw Error('scope_denied');
 const {config}=demo?{}:configFromEnv(env,id,principal);
 // Validate the provider request before contacting the OAuth server.
 if(!demo)plan(id,config,'placeholder-token');
 const token=demo?undefined:await acquireAccessToken(authPlan(id,env,config,Date.now(),byId(id).token),fetcher);
 const request=plan(id,config,token,{demo});
 const start=Date.now();
 // No redirect, no unrestricted URL, no request body supplied by caller, one bounded request.
 let res;try{res=await fetcher(request.url,{method:request.method,headers:request.headers,body:request.body,redirect:'error',signal:AbortSignal.timeout(15000)});}catch{throw Error('provider_unreachable')}
 const data=await boundedJSON(res);
 if(demo){if(data.errors?.length)throw Error("provider_graphql_error");if(path(data,"data.__typename")!=="RootQueryType")throw Error("unexpected_response_shape");return {connector:id,mode,operation:"GraphQL schema connectivity probe (no business records)",records:[],count:0,latency_ms:Date.now()-start,write_enabled:false,source:"vendor_schema_probe",pagination:"not applicable"};}
 const records=extract(id,data,config);
 return {connector:id,mode,operation:byId(id).operation,records,count:records.length,latency_ms:Date.now()-start,write_enabled:false,source:'provider_read',pagination:'single bounded response; not complete data extraction'};
}
export function connectionStatuses(env,principal){return catalog().map(p=>{let state='not_configured';if(p.local_only&&principal?.surface!=='local')return {...p,connection_state:'local_only'};try{const {config}=configFromEnv(env,p.id,principal);plan(p.id,config,'placeholder-token');authPlan(p.id,env,config,Date.now(),p.credential_name);state='configured_unverified'}catch(e){if(e.message!=='connector_not_configured')state='configuration_incomplete_or_denied';}return {...p,connection_state:state};});}

/** Additional fixed Sage Intacct reads. GL header does not prove journal balance. */
const intacctDomains={
 ar:{object:'accounts-receivable/invoice',config_key:'record_id',fields:{id:'key',number:'invoiceNumber',date:'invoiceDate',due_date:'dueDate',status:'state',currency:'currency.txnCurrency'}},
 ap:{object:'accounts-payable/bill',config_key:'ap_record_id',fields:{id:'key',due_date:'dueDate',amount_due:'totalTxnAmountDue',status:'state'}},
 gl:{object:'general-ledger/journal-entry',config_key:'gl_record_id',fields:{id:'key',posting_date:'postingDate'}}
};
export const intacctDomainCatalog=()=>Object.entries(intacctDomains).map(([domain,p])=>({domain,object:p.object,configuration_key:p.config_key,fields:p.fields}));
export async function readIntacctDomain({domain,env={},principal,fetcher=fetch}){
 if(!own(intacctDomains,domain))throw Error('unknown_intacct_domain');
 const {config}=configFromEnv(env,'sage-intacct',principal),p=intacctDomains[domain];
 if(config?.enabled!==true)throw Error('connector_not_configured');
 const key=digits(config[p.config_key]);
 const token=await acquireAccessToken(authPlan('sage-intacct',env,config),fetcher);
 const url='https://api.intacct.com/ia/api/v1/objects/'+p.object+'/'+key;
 const start=Date.now();let response;try{response=await fetcher(url,{method:'GET',headers:{authorization:'Bearer '+token,accept:'application/json'},redirect:'error',signal:AbortSignal.timeout(15000)});}catch{throw Error('provider_unreachable')}
 const data=await boundedJSON(response);
 if(data['ia::meta']?.totalError>0)throw Error('provider_application_error');
 const row=data['ia::result'];if(!row||typeof row!=='object'||Array.isArray(row)||String(row.key)!==key)throw Error('record_scope_mismatch');
 const fields={},provenance={};
 for(const [name,source] of Object.entries(p.fields)){fields[name]=scalar(path(row,source));if(fields[name]!==null)provenance[name]={source_field:source,record_id:key};}
 return {connector:'sage-intacct',domain,source:'provider_read',record:{fields,provenance},count:1,latency_ms:Date.now()-start,complete_population:false,write_enabled:false,limitations:['Only one administrator-configured record key.','AP amount due is not comparable without independently verified transaction currency.','GL header does not include journal lines or establish balance.']};
}
