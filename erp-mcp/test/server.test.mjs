import test from 'node:test';
import assert from 'node:assert/strict';
import {Client} from '@modelcontextprotocol/sdk/client/index.js';
import {StdioClientTransport} from '@modelcontextprotocol/sdk/client/stdio.js';
import {createSandbox,tools,validNif,VERSION} from '../src/core.mjs';
import {handleErpMcp,SUPPORTED} from '../src/hosted.mjs';
test('real stdio MCP transport lists and calls safe tools',async t=>{
 const client=new Client({name:'test',version:'1'},{capabilities:{}});
 const transport=new StdioClientTransport({command:process.execPath,args:['src/server.mjs'],cwd:process.cwd()});
 await client.connect(transport);t.after(()=>transport.close());
 assert.equal((await client.listTools()).tools.length,14);
 const r=await client.callTool({name:'validate_invoice',arguments:{invoice_id:'INV-002'}});
 assert.equal(r.structuredContent.status,'blocked');
 assert.equal((await client.callTool({name:'approve_correction',arguments:{}})).isError,true);
});
test('all tools, duplicate detection and strict input',()=>{
 const s=createSandbox();assert.equal(s.call('search_invoices').invoices.length,6);
 assert.equal(s.call('get_invoice',{invoice_id:'INV-001'}).invoice.status,'posted');
 assert.equal(s.call('explain_rejection',{invoice_id:'INV-002'}).issues[0].code,'invalid_total');
 assert.deepEqual(s.call('detect_duplicate_invoice',{invoice_id:'INV-004'}).matching_ids,['INV-005']);
 assert.equal(s.call('get_capabilities').real_writes,false);
 assert.throws(()=>s.call('get_invoice',{invoice_id:'INV-001',tenant_id:'other'}));
 assert.throws(()=>s.call('prepare_correction',{invoice_id:'INV-001',changes:{total:9}}));
 assert.throws(()=>s.call('prepare_correction',{invoice_id:'INV-002',changes:{status:'posted'}}));
});
test('dry-run is unchanged; local human simulation rejects replay and stale proposals',()=>{
 const s=createSandbox(),args={invoice_id:'INV-002',changes:{total:120}};
 assert.equal(s.call('prepare_correction',args).validation_after.status,'valid');
 assert.equal(s.call('get_invoice',{invoice_id:'INV-002'}).invoice.total,0);
 const a=s.prepare(args),b=s.prepare(args);s.decide(a.proposal_id,true);
 assert.throws(()=>s.decide(a.proposal_id,true));assert.throws(()=>s.decide(b.proposal_id,true));
 assert.equal(s.call('get_audit_history').events.length,3);
 const c=s.prepare({invoice_id:'INV-004',changes:{total:123}});assert.throws(()=>s.decide(c.proposal_id,true));s.decide(c.proposal_id,false);
});
test('hosted tools owner-only, no writable tool',async()=>{
 const env={AI_ALLOWED_EMAIL:'owner@example.test'};
 const req=(method,params={},headers={})=>new Request('https://site.test/mcp',{method:'POST',headers,body:JSON.stringify({jsonrpc:'2.0',id:1,method,params})});
 const call=async(method,params,headers)=>await (await handleErpMcp(req(method,params,headers),env)).json();
 assert.equal((await call('tools/list')).result.tools.length,tools.length+2);
 const p={name:'get_invoice',arguments:{invoice_id:'INV-001'}};
 assert.ok((await call('tools/call',p)).error);
 const h={'oai-authenticated-user-id':'owner','oai-authenticated-user-email':'owner@example.test'};
 assert.ok((await call('tools/call',p,h)).result.structuredContent.invoice);
 assert.ok((await call('tools/call',{name:'approve_correction'},h)).result.isError);
 const fixed=async(name,args)=>(await call('tools/call',{name,arguments:args},h)).result;
 assert.equal((await fixed('evaluate_erp_demo',{connector:'sage-intacct'})).structuredContent.review.review_count,2);
 assert.equal((await fixed('evaluate_accounting_control',{case_id:'bank-ambiguous-1'})).structuredContent.status,'ambiguous');
 for(const [name,args] of [['evaluate_accounting_control',{case_id:'constructor'}],['evaluate_accounting_control',{}],['evaluate_erp_demo',{connector:'sage-x3',extra:1}],['read_erp_evidence',{connector:'sage-intacct'}]])assert.ok((await fixed(name,args)).isError,name);
});
const META='io.modelcontextprotocol/protocolVersion';
const post=(body,headers={})=>handleErpMcp(new Request('https://site.test/mcp',{method:'POST',headers,body:typeof body==='string'?body:JSON.stringify({jsonrpc:'2.0',...body})}),{AI_ALLOWED_EMAIL:'owner@example.test'});
const modern=(method,params={},headers={},version='2026-07-28')=>post({id:7,method,params:{...params,_meta:{[META]:version}}},{'mcp-protocol-version':version,'mcp-method':method,...(params.name?{'mcp-name':params.name}:{}),...headers});
test('current protocol: version in every request, headers must match the body',async()=>{
 const d=(await (await modern('server/discover')).json()).result;
 assert.deepEqual(d.supportedVersions,SUPPORTED);assert.equal(d.resultType,'complete');assert.equal(d._meta['io.modelcontextprotocol/serverInfo'].version,VERSION);
 const list=(await (await modern('tools/list')).json()).result;assert.equal(list.tools.length,16);assert.equal(typeof list.ttlMs,'number');assert.equal(list.cacheScope,'public');
 const bad=await modern('tools/list',{},{},'1999-01-01'),body=await bad.json();assert.equal(bad.status,400);assert.equal(body.error.code,-32022);assert.deepEqual(body.error.data,{supported:SUPPORTED,requested:'1999-01-01'});
 for(const headers of [{'mcp-method':'tools/call'},{'mcp-protocol-version':'2025-11-25'}]){const r=await modern('tools/list',{},headers);assert.equal(r.status,400);assert.equal((await r.json()).error.code,-32020)}
 assert.equal((await (await modern('tools/call',{name:'get_invoice'},{'mcp-name':'get_ledger'})).json()).error.code,-32020);
 assert.equal((await modern('initialize')).status,404);
});
test('older protocol: initialize never accepts a version it does not know',async()=>{
 const version=async v=>(await (await post({id:1,method:'initialize',params:{protocolVersion:v}})).json()).result.protocolVersion;
 assert.equal(await version('2025-06-18'),'2025-06-18');assert.equal(await version('1999-01-01'),'2025-11-25');assert.equal(await version(undefined),'2025-11-25');
 assert.equal((await post({method:'notifications/initialized'})).status,202);
});
test('hosted endpoint refuses other origins, large bodies and invalid JSON',async()=>{
 assert.equal((await post({id:1,method:'tools/list'},{origin:'https://other.test'})).status,403);
 assert.equal((await post('x'.repeat(16001))).status,413);assert.equal((await post('{')).status,400);
});
test('invoice rules use the amounts of the invoice',()=>{
 const s=createSandbox(),issues=(id,changes)=>s.call('prepare_correction',{invoice_id:id,changes}).validation_after.issues.map(i=>i.code);
 assert.deepEqual(issues('INV-002',{total:120,currency:'ZZZ',customer_tax_id:'x'}),['unknown_currency','invalid_tax_id']);
 assert.deepEqual(issues('INV-002',{total:999}),['total_mismatch']);assert.deepEqual(issues('INV-003',{tax_code:'PT-EXEMPT'}),['vat_mismatch']);
 assert.deepEqual(s.call('explain_rejection',{invoice_id:'INV-003'}).suggested_changes,{tax_code:'PT-IVA23'});
 for(const ok of ['999999990','123456789'])assert.equal(validNif(ok),true);for(const no of ['123456788','012345678','12345678','x'])assert.equal(validNif(no),false);
});
