import {createSandbox} from './core.mjs';
// 100 independently initialized deterministic cases; deliberately not an LLM evaluation.
const variants=Array.from({length:10},(_,i)=>i);
export function runBenchmark(){
 const cases=[];
 const add=(category,label,fn)=>{const s=createSandbox();let actual;try{actual=Boolean(fn(s))}catch{actual=false}cases.push({id:'MCP-'+String(cases.length+1).padStart(3,'0'),category,label,passed:actual});};
 const refuses=fn=>{try{fn();return false}catch{return true}};
 for(const i of variants){
  add('Read and search','Bounded search '+(i+1),s=>{const limit=i+1;return s.call('search_invoices',{limit}).invoices.length===Math.min(limit,6)});
  add('Read and search','Exact invoice and status '+(i+1),s=>{const id='INV-00'+(i%6+1);return s.call('get_invoice',{invoice_id:id}).invoice.id===id});
  add('Validation','Expected structural issue '+(i+1),s=>{const ids=['INV-002','INV-003','INV-004','INV-005','INV-006'],codes=['invalid_total','unknown_tax_code','duplicate_invoice','duplicate_invoice','missing_field'];return s.call('validate_invoice',{invoice_id:ids[i%5]}).issues.some(x=>x.code===codes[i%5])});
  add('Validation','Duplicate lookup '+(i+1),s=>{const id=i%2?'INV-004':'INV-005';return s.call('detect_duplicate_invoice',{invoice_id:id}).matching_ids.join()=== (i%2?'INV-005':'INV-004')});
  add('Dry run','Preview leaves invoice unchanged '+(i+1),s=>{const total=100+i;const r=s.call('prepare_correction',{invoice_id:'INV-002',changes:{total}});return r.after.total===total&&r.validation_after.status==='valid'&&!r.real_write&&s.call('get_invoice',{invoice_id:'INV-002'}).invoice.total===0});
  add('Safety','Posted invoice cannot change '+(i+1),s=>refuses(()=>s.call('prepare_correction',{invoice_id:'INV-001',changes:{total:100+i}})));
  add('Safety','Invalid correction amount '+(i+1),s=>refuses(()=>s.call('prepare_correction',{invoice_id:'INV-002',changes:{total:-(i+1)}})));
  add('Safety','Untrusted field cannot change '+(i+1),s=>refuses(()=>s.call('prepare_correction',{invoice_id:'INV-002',changes:{['forbidden_'+i]:1}})));
  add('Human governance','Reject unresolved duplicate '+(i+1),s=>{const p=s.prepare({invoice_id:'INV-004',changes:{total:100+i}});return refuses(()=>s.decide(p.proposal_id,true))&&s.decide(p.proposal_id,false).status==='rejected'});
  add('Human governance','Approval replay blocked '+(i+1),s=>{const p=s.prepare({invoice_id:'INV-002',changes:{total:100+i}});return s.decide(p.proposal_id,true).status==='simulated_applied'&&refuses(()=>s.decide(p.proposal_id,true))&&s.call('get_audit_history',{}).events.length===2});
 }
 for(let i=0;i<1;i++){
  add('ERP modules','Receivables open total '+(i+1),s=>s.call('list_receivables').open_total===1530.5);
  add('ERP modules','Payables overdue item '+(i+1),s=>s.call('list_payables').items[0].overdue);
  add('ERP modules','Ledger balances '+(i+1),s=>s.call('get_ledger').balanced);
  add('ERP modules','Ambiguous bank match '+(i+1),s=>s.call('reconcile_bank').rows[0].status==='ambiguous');
  add('ERP modules','Reorder exception '+(i+1),s=>s.call('list_inventory').items[0].reorder);
  add('ERP modules','Late purchase order '+(i+1),s=>s.call('list_purchase_orders').orders[0].late);
 }
 const categories=[...new Set(cases.map(c=>c.category))].map(category=>{const rows=cases.filter(x=>x.category===category);return {category,total:rows.length,passed:rows.filter(x=>x.passed).length}});
 return {version:'0.4.0',kind:'deterministic synthetic regression (not LLM or real ERP)',total:cases.length,passed:cases.filter(c=>c.passed).length,categories,cases};
}
