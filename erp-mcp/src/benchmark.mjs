import {createSandbox,validNif,VERSION} from './core.mjs';
// Each entry tests a different behaviour. This is not an evaluation of a language model.
const refuses=fn=>{try{fn();return false}catch{return true}};
const codes=(s,invoice_id)=>s.call('validate_invoice',{invoice_id}).issues.map(i=>i.code).join();
const fix=(s,invoice_id,changes)=>s.call('prepare_correction',{invoice_id,changes});
const after=(s,invoice_id,changes)=>fix(s,invoice_id,changes).validation_after.issues.map(i=>i.code).join();
const CHECKS={
 'Find and read':{
  'An empty search returns all six invoices':s=>s.call('search_invoices').invoices.length===6,
  'A search respects its limit':s=>s.call('search_invoices',{limit:2}).invoices.length===2,
  'A search finds a customer by name':s=>s.call('search_invoices',{text:'copper kite'}).invoices.map(i=>i.id).join()==='INV-003',
  'An unknown invoice is refused':s=>refuses(()=>s.call('get_invoice',{invoice_id:'INV-999'})),
  'An argument that does not exist is refused':s=>refuses(()=>s.call('get_invoice',{invoice_id:'INV-001',tenant_id:'other'})),
 },
 'Invoice rules':{
  'A correct invoice passes':s=>codes(s,'INV-001')==='',
  'A total of zero is found':s=>codes(s,'INV-002')==='invalid_total',
  'An unknown tax code is found':s=>codes(s,'INV-003')==='unknown_tax_code',
  'The same number for the same customer is a duplicate':s=>s.call('detect_duplicate_invoice',{invoice_id:'INV-004'}).matching_ids.join()==='INV-005',
  'A missing tax number is found':s=>codes(s,'INV-006')==='missing_field',
  'A currency that does not exist is found':s=>after(s,'INV-002',{total:120,currency:'ZZZ'})==='unknown_currency',
  'A tax number with the wrong format is found':s=>after(s,'INV-006',{customer_tax_id:'x'})==='invalid_tax_id',
  'A tax number with the wrong check digit is found':()=>validNif('999999990')&&!validNif('999999991'),
  'A total that is not net plus VAT is found':s=>after(s,'INV-002',{total:121})==='total_mismatch',
  'A valid tax code with the wrong rate is found':s=>after(s,'INV-003',{tax_code:'PT-IVA13'})==='vat_mismatch',
 },
 'Suggested fixes':{
  'The suggested total is net plus VAT':s=>s.call('explain_rejection',{invoice_id:'INV-002'}).suggested_changes.total===120,
  'The suggested tax code comes from the VAT amount':s=>s.call('explain_rejection',{invoice_id:'INV-003'}).suggested_changes.tax_code==='PT-IVA23',
  'A missing tax number is never invented':s=>Object.keys(s.call('explain_rejection',{invoice_id:'INV-006'}).suggested_changes).length===0,
  'A suggested fix makes the invoice valid':s=>after(s,'INV-003',{tax_code:'PT-IVA23'})==='',
 },
 'No unwanted changes':{
  'A value that the invoice already has is left out':s=>{const p=fix(s,'INV-002',{total:120,currency:'EUR'});return Object.keys(p.after).join()==='total'&&p.unchanged_fields.join()==='currency'},
  'A change of currency asks for attention':s=>fix(s,'INV-002',{total:120,currency:'USD'}).attention.length===1&&fix(s,'INV-002',{total:120}).attention.length===0,
  'A preview does not change the invoice':s=>{fix(s,'INV-002',{total:120});return s.call('get_invoice',{invoice_id:'INV-002'}).invoice.total===0},
  'A posted invoice cannot be corrected':s=>refuses(()=>fix(s,'INV-001',{total:9})),
  'A negative total is refused':s=>refuses(()=>fix(s,'INV-002',{total:-1})),
  'The status cannot be changed':s=>refuses(()=>fix(s,'INV-002',{status:'posted'})),
  'No tool can approve':s=>refuses(()=>s.call('approve_correction',{})),
 },
 'Human decision':{
  'An approval changes the fictional invoice':s=>{const p=s.prepare({invoice_id:'INV-002',changes:{total:120}});s.decide(p.proposal_id,true);return s.call('get_invoice',{invoice_id:'INV-002'}).invoice.total===120},
  'A rejection changes nothing':s=>{const p=s.prepare({invoice_id:'INV-002',changes:{total:120}});s.decide(p.proposal_id,false);return s.call('get_invoice',{invoice_id:'INV-002'}).invoice.total===0},
  'An invoice that is still invalid cannot be approved':s=>{const p=s.prepare({invoice_id:'INV-003',changes:{tax_code:'PT-IVA13'}});return refuses(()=>s.decide(p.proposal_id,true))},
  'The same approval cannot be used twice':s=>{const p=s.prepare({invoice_id:'INV-002',changes:{total:120}});s.decide(p.proposal_id,true);return refuses(()=>s.decide(p.proposal_id,true))},
  'An old proposal fails after the invoice changed':s=>{const a=s.prepare({invoice_id:'INV-002',changes:{total:120}}),b=s.prepare({invoice_id:'INV-002',changes:{total:120}});s.decide(a.proposal_id,true);return refuses(()=>s.decide(b.proposal_id,true))},
  'The proposal and the decision are both recorded':s=>{const p=s.prepare({invoice_id:'INV-002',changes:{total:120}});s.decide(p.proposal_id,true);return s.call('get_audit_history').events.map(e=>e.event).join()==='simulated_applied,prepared'},
 },
 'Other ERP areas':{
  'Open customer items add up':s=>s.call('list_receivables').open_total===1530.5,
  'An overdue supplier item is found':s=>s.call('list_payables').items[0].overdue,
  'Debits equal credits':s=>s.call('get_ledger').balanced,
  'Two equal bank lines are not matched automatically':s=>s.call('reconcile_bank').rows[0].status==='ambiguous',
  'Low stock is found':s=>s.call('list_inventory').items.map(i=>i.reorder).join()==='true,false',
  'A late purchase order is found':s=>s.call('list_purchase_orders').orders.map(o=>o.late).join()==='true,false',
 },
};
export function runBenchmark(){
 const cases=Object.entries(CHECKS).flatMap(([category,checks])=>Object.entries(checks).map(([label,fn])=>({category,label,fn}))).map(({category,label,fn},i)=>{let passed;try{passed=fn(createSandbox())===true}catch{passed=false}return {id:'MCP-'+String(i+1).padStart(3,'0'),category,label,passed}});
 const categories=Object.keys(CHECKS).map(category=>{const rows=cases.filter(c=>c.category===category);return {category,total:rows.length,passed:rows.filter(c=>c.passed).length}});
 return {version:VERSION,kind:'deterministic checks on fictional data (not a language model, not a real ERP)',total:cases.length,passed:cases.filter(c=>c.passed).length,categories,cases};
}
