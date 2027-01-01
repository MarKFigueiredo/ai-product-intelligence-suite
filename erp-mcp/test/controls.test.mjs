import test from 'node:test';
import assert from 'node:assert/strict';
import {minor,runControlCase,runControlBenchmark,controlCatalog,reconcileBank,checkJournal,matchPurchase} from '../src/controls.mjs';
import {readIntacctDomain} from '../src/connectors.mjs';
test('128 synthetic variants match predeclared outcomes; no writes',()=>{
 const r=runControlBenchmark();assert.equal(r.total,128);assert.equal(r.passed,128);
 for(const c of controlCatalog()){const v=runControlCase(c.id);assert.equal(v.write_enabled,false);for(const f of v.review.findings)for(const id of f.evidence)assert.ok(v.records.some(x=>x.id===id));}
});
test('exact currency minor units, precision and scope',()=>{
 assert.equal(minor('0.10','EUR')+minor('0.20','EUR'),30n);assert.equal(minor('1.234','KWD'),1234n);assert.equal(minor('200','JPY'),200n);
 assert.throws(()=>minor('1.1','JPY'));assert.throws(()=>minor('1.001','EUR'));assert.throws(()=>minor(0.1,'EUR'));assert.throws(()=>minor('1','UNK'));
 assert.equal(runControlCase('bank-ambiguous-1').details.candidate_ids.length,2);
 assert.equal(runControlCase('journal-mixed-1').status,'blocked');
 const b={id:'a',company:'A',currency:'EUR',date:'2026-02-30',amount:'1',reference:'ABC'};
 assert.throws(()=>reconcileBank({bank:[b],ledger:[]}),/invalid_date/);
 assert.throws(()=>reconcileBank({bank:[{...b,date:'2026-02-28'}],ledger:[{...b,date:'2026-02-28'}]}),/duplicate_evidence_id/);
 const j=(id,d,c)=>({id,company:'A',currency:'EUR',debit:d,credit:c});
 assert.equal(checkJournal({lines:[j('1','0.10','0'),j('2','0.20','0'),j('3','0','0.30')]}).status,'balanced');
 const p=(id,q,n)=>({id,company:'A',currency:'EUR',item:'I',purchase_line:'1',quantity:q,net_amount:n,amount_basis:'net_excluding_tax'});
 assert.equal(matchPurchase({bill:p('B',1,'0.30'),order:p('P',3,'0.90'),receipt:p('R',2,null)}).status,'candidate');
});
const principal={subject:'owner',tenant:'t1',role:'connector_reader'};
const env={ERP_INTACCT_TOKEN:'fixture-token',ERP_CONNECTIONS_JSON:JSON.stringify({'sage-intacct':{tenant:'t1',enabled:true,record_id:'11',ap_record_id:'12',gl_record_id:'13'}})};
for(const [domain,object,key,extra] of [['ar','accounts-receivable/invoice','11',{invoiceNumber:'AR-11'}],['ap','accounts-payable/bill','12',{totalTxnAmountDue:'23.45',dueDate:'2027-01-10'}],['gl','general-ledger/journal-entry','13',{postingDate:'2027-01-01'}]])test('Sage Intacct '+domain+' fixed scoped read',async()=>{
 const r=await readIntacctDomain({domain,env,principal,fetcher:async(url,req)=>{assert.equal(url,'https://api.intacct.com/ia/api/v1/objects/'+object+'/'+key);assert.equal(req.method,'GET');assert.equal(req.redirect,'error');return Response.json({'ia::result':{key,...extra,private_name:'never_return'}})}});
 assert.equal(r.record.fields.id,key);assert.equal(r.write_enabled,false);assert.doesNotMatch(JSON.stringify(r),/never_return|fixture-token/);
});
test('Sage domain rejects arbitrary key, path, tenant and response mismatch',async()=>{
 let count=0;const fetcher=async()=>{count++;return Response.json({'ia::result':{key:'999'}})};
 await assert.rejects(readIntacctDomain({domain:'../bill',env,principal,fetcher}),/unknown/);
 await assert.rejects(readIntacctDomain({domain:'ap',env,principal:{...principal,tenant:'other'},fetcher}),/scope_denied/);
 await assert.rejects(readIntacctDomain({domain:'ap',env:{...env,ERP_CONNECTIONS_JSON:JSON.stringify({'sage-intacct':{tenant:'t1',enabled:true,ap_record_id:'../other'}})},principal,fetcher}),/invalid_configuration/);
 assert.equal(count,0);
 await assert.rejects(readIntacctDomain({domain:'ap',env,principal,fetcher}),/record_scope_mismatch/);assert.equal(count,1);
});
import {createConnectorApi} from '../src/connector-api.mjs';
test('Work Intacct AP probe is authorized, gated, and returns metadata only',async()=>{
 const api=createConnectorApi(async()=>Response.json({'ia::result':{key:'12',totalTxnAmountDue:'23.45',private_name:'secret-record'}}));
 const req=(connector='sage-intacct',email='owner@example.test')=>new Request('https://work.example/api/erp/probe',{method:'POST',headers:{origin:'https://work.example','content-type':'application/json','oai-authenticated-user-id':'owner','oai-authenticated-user-email':email},body:JSON.stringify({connector,mode:'intacct-ap',consent:true})});
 const config={...env,AI_ALLOWED_EMAIL:'owner@example.test',ERP_HOSTED_TENANT:'t1',ERP_CONNECTORS_ENABLED:'true'};
 assert.equal((await api(req(),{...config,ERP_CONNECTORS_ENABLED:'false'})).status,503);
 assert.equal((await api(req('sage-x3'),config)).status,400);
 assert.equal((await api(req('sage-intacct','stranger@example.test'),config)).status,403);
 const r=await api(req(),config),d=await r.json();assert.equal(r.status,200);assert.equal(d.domain,'ap');assert.equal(d.records_returned,false);assert.doesNotMatch(JSON.stringify(d),/23.45|secret-record/);
});
