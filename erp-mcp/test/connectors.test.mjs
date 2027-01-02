import test from 'node:test';
import assert from 'node:assert/strict';
import {readConnector,connectionStatuses,CONNECTORS,DEMO_URL} from '../src/connectors.mjs';
import {createConnectorApi} from '../src/connector-api.mjs';
const principal={subject:'owner',tenant:'t1',role:'connector_reader',surface:'local'};
const uuid='00000000-0000-0000-0000-000000000001';
const profiles={
 'sage-x3':{endpoint:'https://api.eu-sagex3.com/v1/service/X3CLOUDV2_TEST/api',folder:'TEST'},
 'sage-intacct':{record_id:'11'},
 'business-central':{tenant_id:uuid,company_id:uuid,environment:'Sandbox',record_id:uuid},
 'dynamics-finance':{origin:'https://sandbox.operations.dynamics.com',company_code:'DEMO'},
 'sap-s4':{origin:'https://sandbox.s4hana.cloud.sap',company_code:'DEMO'},
 'netsuite':{origin:'https://test-sb1.suitetalk.api.netsuite.com',record_id:'11'},
 'oracle-fusion':{origin:'https://sandbox.oraclecloud.com',record_id:'11'},
 'quickbooks-online':{realm_id:'123',record_id:'11'},
 'acumatica':{origin:'https://acu.example.test',endpoint_name:'Default',endpoint_version:'24.200.001',record_id:uuid},
 'xero':{tenant_id:uuid,record_id:uuid},
 'primavera-v10':{origin:'https://primavera.example.test',record_id:'TEST'},
 'cargowise':{origin:'https://gateway.example.test',company_code:'DEMO',record_id:'CW-01'}
};
const fixtures={
 'sage-x3':{data:{xtremX3MasterData:{businessPartner:{query:{edges:[{node:{code:'TEST',isActive:true,name:'not projected'}}]}}}}},
 'sage-intacct':{'ia::result':{key:'11',invoiceNumber:'TEST',currency:{txnCurrency:'EUR'},customer:{name:'not projected'}}},
 'business-central':{id:uuid,number:'TEST',totalAmountIncludingTax:100,currencyCode:'EUR',customerName:'not projected'},
 'dynamics-finance':{value:[{CustomerAccount:'TEST',dataAreaId:'DEMO',name:'not projected'}]},
 'sap-s4':{d:{results:[{BillingDocument:'TEST',CompanyCode:'DEMO',TotalNetAmount:'100.00',TransactionCurrency:'EUR'}]}},
 'netsuite':{id:'11',tranId:'TEST',total:100,entity:{name:'not projected'}},
 'oracle-fusion':{CustomerTransactionId:11,TransactionNumber:'TEST',InvoiceCurrencyCode:'EUR'},
 'quickbooks-online':{Invoice:{Id:'11',DocNumber:'TEST',CurrencyRef:{value:'USD'},TotalAmt:100,CustomerRef:{name:'not projected'}}},
 'acumatica':{id:uuid,OrderNbr:{value:'TEST'},OrderTotal:{value:12},Details:['not projected']},
 'xero':{Invoices:[{InvoiceID:uuid,InvoiceNumber:'TEST',Type:'ACCREC',CurrencyCode:'EUR',Total:42,Contact:{Name:'not projected'}}]},
 'primavera-v10':{Cliente:'TEST',Nome:'not projected'},
 'cargowise':{reference:'CW-01',company:'DEMO',document_number:'TEST',gross_amount:'20.00',details:'not projected'}
};
const envFor=(id,c={})=>({ERP_CONNECTIONS_JSON:JSON.stringify({[id]:{enabled:true,tenant:'t1',...profiles[id],...c}}),[CONNECTORS.find(x=>x.id===id).token]:'fake-token-123',
 ERP_ACUMATICA_ORIGIN:profiles.acumatica.origin,ERP_PRIMAVERA_ORIGIN:profiles['primavera-v10'].origin,ERP_CARGOWISE_GATEWAY_ORIGIN:profiles.cargowise.origin});
for(const p of CONNECTORS)test(p.name+' read contract and projection',async()=>{
 let hit=0;const r=await readConnector({id:p.id,env:envFor(p.id),principal,fetcher:async(url,req)=>{hit++;assert.equal(new URL(url).protocol,'https:');assert.equal(req.redirect,'error');assert.equal(req.headers.authorization,'Bearer fake-token-123');assert.equal(req.method,p.id==='sage-x3'?'POST':'GET');if(p.id==='sage-x3'){assert.equal(req.headers['x-xtrem-endpoint'],'TEST');assert.match(JSON.parse(req.body).query,/^query /);assert.doesNotMatch(req.body,/mutation/);}else assert.equal(req.body,undefined);return Response.json(fixtures[p.id]);}});
 assert.equal(hit,1);assert.equal(r.count,1);assert.equal(r.write_enabled,false);assert.doesNotMatch(JSON.stringify(r),/not projected|fake-token/);
});
test('public Sage demo fixed route, no token',async()=>{
 const r=await readConnector({id:'sage-x3',principal,mode:'vendor-demo',fetcher:async(url,req)=>{assert.equal(url,DEMO_URL);assert.equal(req.headers.authorization,undefined);assert.match(req.body,/__typename/);return Response.json({data:{__typename:'RootQueryType'}})}});assert.equal(r.count,0);assert.equal(r.source,'vendor_schema_probe');
});
test('expanded connectors use fixed scoped routes and bounded records',async()=>{
 const expected={
  'quickbooks-online':'https://sandbox-quickbooks.api.intuit.com/v3/company/123/invoice/11',
  'acumatica':'https://acu.example.test/entity/Default/24.200.001/SalesOrder/'+uuid,
  'xero':'https://api.xero.com/api.xro/2.0/Invoices/'+uuid,
  'primavera-v10':'https://primavera.example.test/WebApi/Base/Clientes/Edita/TEST',
  'cargowise':'https://gateway.example.test/v1/companies/DEMO/transactions/CW-01'
 };
 for(const [id,url] of Object.entries(expected)){
  await readConnector({id,env:envFor(id),principal,fetcher:async(actual,req)=>{
   assert.equal(actual.split('?')[0],url);
   if(id==='xero')assert.equal(req.headers['xero-tenant-id'],uuid);
   return Response.json(fixtures[id]);
  }});
 }
 const fetcher=()=>assert.fail('provider request before scope validation');
 for(const id of ['acumatica','primavera-v10','cargowise']){
  await assert.rejects(readConnector({id,env:envFor(id),principal:{...principal,surface:'hosted'},fetcher}),/local_connector_required/);
  await assert.rejects(readConnector({id,env:envFor(id,{origin:'https://other.example.test'}),principal,fetcher}),/invalid_endpoint/);
 }
 await assert.rejects(readConnector({id:'cargowise',env:envFor('cargowise'),principal,fetcher:async()=>Response.json({...fixtures.cargowise,company:'OTHER'})}),/scope_mismatch/);
 await assert.rejects(readConnector({id:'xero',env:envFor('xero'),principal,fetcher:async()=>Response.json({Invoices:[{InvoiceID:uuid,Type:'ACCPAY'}]})}),/unexpected_response_shape/);
});
test('SSRF, tenant, disabled, injection, record and company mismatch are blocked',async()=>{
 let calls=0;const fetcher=async()=>{calls++;return Response.json(fixtures['sage-x3'])};
 for(const [id,c] of [['sage-x3',{endpoint:'https://localhost/v1/service/X/api'}],['sage-x3',{endpoint:'https://api.eu-sagex3.com.evil.example/v1/service/X/api'}],['sage-x3',{folder:'TEST\r\nAuthorization: x'}],['netsuite',{origin:'http://127.0.0.1'}],['netsuite',{origin:'https://test.suitetalk.api.netsuite.com@evil.example'}],['sage-intacct',{record_id:'11/../../workflows'}],['sap-s4',{company_code:"DEMO' or '1' eq '1"}],['sage-intacct',{tenant:'t2'}],['sage-intacct',{enabled:false}]])await assert.rejects(readConnector({id,env:envFor(id,c),principal,fetcher}));
 assert.equal(calls,0);
 await assert.rejects(readConnector({id:'sage-intacct',env:envFor('sage-intacct'),principal,fetcher:async()=>Response.json({'ia::result':{key:'12'}})}),/record_scope/);
 await assert.rejects(readConnector({id:'sap-s4',env:envFor('sap-s4'),principal,fetcher:async()=>Response.json({d:{results:[{BillingDocument:'11',CompanyCode:'OTHER'}]}})}),/scope_mismatch/);
});
test('provider failures and invalid shape are explicit, not substituted with demo data',async()=>{
 const params={id:'sage-x3',principal,mode:'vendor-demo'};
 for(const [response,error] of [[new Response('',{status:401}),/provider_http_401/],[Response.json({errors:[{message:'no access'}]}),/provider_graphql_error/],[Response.json({random:1}),/unexpected_response_shape/],[new Response('x'.repeat(260000),{headers:{'content-type':'application/json'}}),/response_too_large/]])await assert.rejects(readConnector({...params,fetcher:async()=>response}),error);
 assert.equal(connectionStatuses(envFor('sage-x3'),principal).find(x=>x.id==='sage-x3').connection_state,'configured_unverified');
});
test('hosted API gates ownership, origin, consent, real connectivity and returns metadata only',async()=>{
 let calls=0;const api=createConnectorApi(async()=>{calls++;return Response.json({data:{__typename:'RootQueryType'}})});
 const env={AI_ALLOWED_EMAIL:'owner@example.test',ERP_HOSTED_TENANT:'t1'};
 const req=(auth=true,mode='vendor-demo',origin='https://test.example',extra={})=>new Request('https://test.example/api/erp/probe',{method:'POST',headers:{'content-type':'application/json',origin,...(auth?{'oai-authenticated-user-id':'owner','oai-authenticated-user-email':'owner@example.test'}:{})},body:JSON.stringify({connector:'sage-x3',mode,consent:true,...extra})});
 assert.equal((await api(req(false),env)).status,403);assert.equal((await api(req(true,'vendor-demo','https://evil.example'),env)).status,403);assert.equal((await api(req(true,'configured'),env)).status,503);assert.equal((await api(req(true,'vendor-demo','https://test.example',{url:'https://evil.example'}),env)).status,400);assert.equal(calls,0);
 const r=await (await api(req(),env)).json();assert.equal(r.status,'vendor_schema_verified');assert.equal(r.records_returned,false);assert.equal('records' in r,false);assert.equal(calls,1);
});
