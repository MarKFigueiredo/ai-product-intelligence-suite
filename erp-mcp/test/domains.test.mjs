import test from 'node:test';
import assert from 'node:assert/strict';
import {createSandbox,tools} from '../src/core.mjs';
import {createErpAdapter} from '../src/adapter.mjs';
test('six module adapters and exact balances',()=>{
 const s=createSandbox();assert.equal(tools.length,14);
 assert.equal(s.call('list_receivables').open_total,1530.5);assert.equal(s.call('list_payables').open_total,950);
 assert.equal(s.call('get_ledger').balanced,true);
 assert.deepEqual(s.call('reconcile_bank').rows.map(x=>x.status),['ambiguous','matched','unmatched','ambiguous']);
 assert.equal(s.call('list_inventory').items[0].reorder,true);assert.equal(s.call('list_purchase_orders').orders[0].late,true);
});
test('tenant and role scope fails closed',()=>{
 assert.throws(()=>createErpAdapter({principal:{subject:'x',tenant:'other',role:'reviewer'}}));
 const r=createErpAdapter({principal:{subject:'x',tenant:'demo-tenant',role:'reader'}});
 assert.equal(r.listTools().length,13);
 assert.throws(()=>r.call('prepare_correction',{invoice_id:'INV-002',changes:{total:9}}));
 assert.throws(()=>r.call('list_receivables',{tenant_id:'other'}));
});
