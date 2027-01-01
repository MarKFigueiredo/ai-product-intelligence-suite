import test from 'node:test';
import assert from 'node:assert/strict';
import {demoEvidence,evidenceCatalog,normalizeEvidence,reviewEvidence} from '../src/evidence.mjs';
import {authPlan,acquireAccessToken} from '../src/oauth.mjs';
import {readConnector,connectionStatuses} from '../src/connectors.mjs';
import {Client} from '@modelcontextprotocol/sdk/client/index.js';
import {StdioClientTransport} from '@modelcontextprotocol/sdk/client/stdio.js';
for(const {connector} of evidenceCatalog()) test(connector+' canonical evidence and provenance',()=>{
 const {batch,review}=demoEvidence(connector);
 assert.equal(batch.source,'synthetic_fixture');
 assert.equal(batch.complete_population,false);assert.equal(review.write_enabled,false);
 for(const row of batch.records){assert.ok(row.provenance.id.source_field);for(const [k,v] of Object.entries(row.fields))if(v!==null)assert.ok(row.provenance[k].source_field);}
 for(const f of review.findings)for(const e of f.evidence)assert.ok(batch.records.some(r=>r.evidence_id===e));
});
test('review does not conflate amount/currency semantics or infer success from missing fields',()=>{
 const s=demoEvidence('sap-s4');assert.equal(s.batch.records[0].fields.net_amount,'100.00');assert.equal(s.batch.records[0].fields.gross_amount,undefined);
 assert.ok(s.review.findings.some(f=>f.code==='AMOUNT_CURRENCY_UNCONFIRMED'));
 const n=demoEvidence('netsuite');assert.equal(n.batch.records[0].fields.currency_reference,'US Dollar');assert.equal(n.batch.records[0].fields.currency,undefined); // reference not promoted to ISO
 assert.ok(demoEvidence('sage-intacct').review.findings.some(f=>f.code==='DUE_BEFORE_DOCUMENT'));
 assert.ok(demoEvidence('business-central').review.findings.some(f=>f.code==='INVALID_FIELD_FORMAT'));
 assert.ok(demoEvidence('sage-x3').review.findings.some(f=>f.code==='REPEATED_SOURCE_ID'));
 assert.equal(reviewEvidence(normalizeEvidence({connector:'sage-x3',source:'provider_read',records:[]})).findings[0].code,'EMPTY_BOUNDED_SAMPLE');
 assert.throws(()=>normalizeEvidence({connector:'sage-x3',source:'unknown',records:[]}));
});
const uuid='00000000-0000-0000-0000-000000000001',principal={subject:'owner',tenant:'t1',role:'connector_reader'};
const config={tenant:'t1',enabled:true,tenant_id:uuid,environment:'Sandbox',company_id:uuid,record_id:uuid,auth_mode:'entra_client_credentials'};
const env={ERP_BC_CLIENT_ID:uuid,ERP_BC_CLIENT_SECRET:'fixture-secret',ERP_CONNECTIONS_JSON:JSON.stringify({'business-central':config})};
test('OAuth credentials scoped to fixed token endpoint and provider; no token in returned records',async()=>{
 let count=0;
 const r=await readConnector({id:'business-central',env,principal,fetcher:async(url,req)=>{
  count++;assert.equal(req.redirect,'error');
  if(count===1){assert.equal(url,'https://login.microsoftonline.com/'+uuid+'/oauth2/v2.0/token');assert.equal(new URLSearchParams(req.body).get('scope'),'https://api.businesscentral.dynamics.com/.default');return Response.json({access_token:'fixture-access-token',token_type:'Bearer',expires_in:3600});}
  assert.equal(new URL(url).hostname,'api.businesscentral.dynamics.com');assert.equal(req.headers.authorization,'Bearer fixture-access-token');return Response.json({id:uuid,totalAmountIncludingTax:100,currencyCode:'EUR'});
 }});
 assert.equal(count,2);assert.equal(r.count,1);assert.doesNotMatch(JSON.stringify(r),/fixture-access|fixture-secret/);
 assert.equal(connectionStatuses(env,principal).find(p=>p.id==='business-central').connection_state,'configured_unverified');
});
test('OAuth failures, invalid scope, unsupported mode, expiration, tenant denial fail closed',async()=>{
 assert.throws(()=>authPlan('sage-intacct',{},{auth_mode:'entra_client_credentials'}),/unsupported/);
 assert.throws(()=>authPlan('sage-intacct',{ERP_INTACCT_TOKEN:'fixture-token',ERP_INTACCT_TOKEN_EXPIRES_AT:'2000-01-01'},{}),/expired/);
 let count=0;const fetcher=async()=>{count++;return Response.json({error:'secret'}, {status:401})};
 await assert.rejects(readConnector({id:'business-central',env,principal,fetcher}),/oauth_http_401/);assert.equal(count,1);
 await assert.rejects(readConnector({id:'business-central',env,principal:{...principal,tenant:'other'},fetcher}),/scope_denied/);assert.equal(count,1);
 await assert.rejects(acquireAccessToken(authPlan('business-central',env,config),async()=>Response.json({access_token:'fixture-token',token_type:'not-bearer',expires_in:3600})),/invalid_response/);
});
test('local MCP exposes synthetic review and hides real evidence unless explicitly enabled',async t=>{
 const client=new Client({name:'evidence-test',version:'1'},{capabilities:{}});
 const transport=new StdioClientTransport({command:process.execPath,args:['src/connector-server.mjs'],cwd:process.cwd(),env:{ERP_ALLOW_LOCAL_DATA:'false'}});
 await client.connect(transport);t.after(()=>transport.close());
 const names=(await client.listTools()).tools.map(x=>x.name);assert.ok(names.includes('evaluate_erp_demo'));assert.ok(!names.includes('read_erp_evidence'));
 const r=await client.callTool({name:'evaluate_erp_demo',arguments:{connector:'sage-x3'}});assert.equal(r.structuredContent.review.review_count,1);
 assert.equal((await client.callTool({name:'read_erp_evidence',arguments:{connector:'sage-x3'}})).isError,true);
});
