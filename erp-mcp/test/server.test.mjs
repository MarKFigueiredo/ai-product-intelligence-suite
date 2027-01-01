import test from 'node:test';
import assert from 'node:assert/strict';
import {Client} from '@modelcontextprotocol/sdk/client/index.js';
import {StdioClientTransport} from '@modelcontextprotocol/sdk/client/stdio.js';
import {createSandbox,tools} from '../src/core.mjs';
import {handleErpMcp} from '../src/hosted.mjs';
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
 assert.equal((await call('server/discover')).result.supportedVersions[0],'2026-07-28');
 assert.equal((await call('tools/list')).result.tools.length,tools.length+2);
 const p={name:'get_invoice',arguments:{invoice_id:'INV-001'}};
 assert.ok((await call('tools/call',p)).error);
 const h={'oai-authenticated-user-id':'owner','oai-authenticated-user-email':'owner@example.test'};
 assert.ok((await call('tools/call',p,h)).result.structuredContent.invoice);
 assert.ok((await call('tools/call',{name:'approve_correction'},h)).result.isError);
 const demo=await call('tools/call',{name:'evaluate_erp_demo',arguments:{connector:'sage-intacct'}},h);assert.equal(demo.result.structuredContent.review.review_count,2);
 assert.equal((await call('tools/call',{name:'evaluate_accounting_control',arguments:{case_id:'bank-ambiguous-1'}},h)).result.structuredContent.status,'ambiguous');
 assert.ok((await call('tools/call',{name:'read_erp_evidence',arguments:{connector:'sage-intacct'}},h)).result.isError);
});
