// Portable fictional ERP engine. No network, credentials or real ERP mutation.
export const invoices = [
  {id:'INV-001',invoice_number:'FT DEMO/001',customer_name:'Atlas Components (fictional)',customer_tax_id:'DEMO-PT-01',country:'PT',tax_code:'PT-IVA23',currency:'EUR',total:1230.50,status:'posted'},
  {id:'INV-002',invoice_number:'FT DEMO/002',customer_name:'Nebula Logistics (fictional)',customer_tax_id:'DEMO-PT-02',country:'PT',tax_code:'PT-IVA23',currency:'EUR',total:0,status:'draft'},
  {id:'INV-003',invoice_number:'FT DEMO/003',customer_name:'Copper Kite (fictional)',customer_tax_id:'DEMO-PT-03',country:'PT',tax_code:'UNKNOWN',currency:'EUR',total:420,status:'draft'},
  {id:'INV-004',invoice_number:'FT DEMO/004',customer_name:'Indigo Brick (fictional)',customer_tax_id:'DEMO-PT-04',country:'PT',tax_code:'PT-IVA13',currency:'EUR',total:240,status:'draft'},
  {id:'INV-005',invoice_number:'FT DEMO/004',customer_name:'Indigo Brick (fictional)',customer_tax_id:'DEMO-PT-04',country:'PT',tax_code:'PT-IVA13',currency:'EUR',total:240,status:'draft'},
  {id:'INV-006',invoice_number:'FT DEMO/006',customer_name:'Silver Oak (fictional)',customer_tax_id:'',country:'PT',tax_code:'PT-IVA6',currency:'EUR',total:180,status:'draft'}
];
const str = {type:'string',minLength:1,maxLength:160};
const id = {invoice_id:str};
const fields = {tax_code:{type:'string',maxLength:40},customer_tax_id:{type:'string',maxLength:80},currency:{type:'string',pattern:'^[A-Z]{3}$'},description:{type:'string',maxLength:200},total:{type:'number',exclusiveMinimum:0,maximum:10000000}};
const schema = (properties,required=[])=>({type:'object',properties,required,additionalProperties:false});
const tool = (name,description,props,required=[])=>({name,description,inputSchema:schema(props,required),annotations:{readOnlyHint:true,destructiveHint:false,openWorldHint:false}});
export const tools = [
 tool('search_invoices','Search fictional invoices. No production ERP access.',{text:{type:'string',maxLength:160},limit:{type:'integer',minimum:1,maximum:100}}),
 tool('get_invoice','Read a fictional invoice by ID.',id,['invoice_id']),
 tool('validate_invoice','Check configured demo rules; not legal or tax certification.',id,['invoice_id']),
 tool('explain_rejection','Explain failed demo checks with field evidence.',id,['invoice_id']),
 tool('detect_duplicate_invoice','Find matching invoice number and customer identifier.',id,['invoice_id']),
 tool('prepare_correction','Preview an allowed correction. Does not write, approve or store a proposal.',{...id,changes:schema(fields)},['invoice_id','changes']),
 tool('get_audit_history','Read this sandbox session’s simulated events. Hosted stateless sessions have no persistent history.',{limit:{type:'integer',minimum:1,maximum:100}}),
 tool('list_receivables','List synthetic open customer items and overdue balances.',{}),
 tool('list_payables','List synthetic open supplier items and overdue balances.',{}),
 tool('get_ledger','Read balanced fictional journal lines and totals.',{}),
 tool('reconcile_bank','Match fictional bank lines to ledger entries by currency, reference and exact amount; no posting.',{}),
 tool('list_inventory','Read fictional stock levels and reorder exceptions.',{}),
 tool('list_purchase_orders','Read fictional purchase orders and delivery exceptions.',{}),
 tool('get_capabilities','Describe adapter, data scope, approval boundary and limitations.',{})
];
// Fixed synthetic domain records; values are illustrative, not actual accounts.
const ar=[{id:'AR-01',customer:'Atlas (fictional)',currency:'EUR',amount:1230.50,due:'2026-12-10',settled:0},{id:'AR-02',customer:'Nebula (fictional)',currency:'EUR',amount:400,due:'2027-01-20',settled:100}];
const ap=[{id:'AP-01',supplier:'Copper (fictional)',currency:'EUR',amount:850,due:'2026-12-22',settled:0},{id:'AP-02',supplier:'Indigo (fictional)',currency:'EUR',amount:120,due:'2027-01-18',settled:20}];
const journal=[{id:'JE-01',reference:'PAY-001',account:'Bank',debit:300,credit:0,currency:'EUR'},{id:'JE-02',reference:'PAY-001',account:'Receivables',debit:0,credit:300,currency:'EUR'},{id:'JE-03',reference:'SUP-001',account:'Payables',debit:120,credit:0,currency:'EUR'},{id:'JE-04',reference:'SUP-001',account:'Bank',debit:0,credit:120,currency:'EUR'}];
const bank=[{id:'B-01',reference:'PAY-001',amount:300,currency:'EUR'},{id:'B-02',reference:'SUP-001',amount:-120,currency:'EUR'},{id:'B-03',reference:'UNKNOWN',amount:-25,currency:'EUR'},{id:'B-04',reference:'PAY-001',amount:300,currency:'EUR'}];
const stock=[{sku:'DEMO-SKU-A',on_hand:12,reserved:8,reorder_point:10},{sku:'DEMO-SKU-B',on_hand:80,reserved:15,reorder_point:20}];
const orders=[{id:'PO-01',supplier:'Copper (fictional)',ordered:20,received:10,expected:'2026-12-20'},{id:'PO-02',supplier:'Indigo (fictional)',ordered:10,received:10,expected:'2027-01-12'}];
const effectiveDate='2027-01-01';
const age=rows=>({as_of:effectiveDate,items:rows.map(r=>({...r,open:r.amount-r.settled,overdue:r.due<effectiveDate&&r.amount>r.settled})),open_total:rows.reduce((s,r)=>s+r.amount-r.settled,0),currency:'EUR'});
function domain(name){switch(name){
 case 'list_receivables':return age(ar);
 case 'list_payables':return age(ap);
 case 'get_ledger':{const debit=journal.reduce((s,r)=>s+r.debit,0),credit=journal.reduce((s,r)=>s+r.credit,0);return {entries:journal,debit,credit,balanced:debit===credit,currency:'EUR'};}
 case 'reconcile_bank':return {rows:bank.map(b=>{const peers=bank.filter(x=>x.reference===b.reference&&x.amount===b.amount&&x.currency===b.currency);const matches=journal.filter(j=>j.account==='Bank'&&j.reference===b.reference&&j.debit-j.credit===b.amount&&j.currency===b.currency);return {...b,status:peers.length>1?'ambiguous':matches.length===1?'matched':'unmatched',candidate_ids:matches.map(x=>x.id)}}),real_write:false};
 case 'list_inventory':return {items:stock.map(s=>({...s,available:s.on_hand-s.reserved,reorder:s.on_hand-s.reserved<s.reorder_point}))};
 case 'list_purchase_orders':return {as_of:effectiveDate,orders:orders.map(o=>({...o,outstanding:o.ordered-o.received,late:o.expected<effectiveDate&&o.ordered>o.received}))};
 default:return undefined;
}}
export function createSandbox(){
 const records=structuredClone(invoices), audit=[], proposals=new Map();
 const row=id=>{const r=records.find(x=>x.id===id);if(!r)throw Error('Invoice not found');return r};
 const duplicate=r=>records.filter(x=>x.id!==r.id&&x.customer_tax_id&&x.customer_tax_id===r.customer_tax_id&&x.invoice_number===r.invoice_number).map(x=>x.id);
 const validate=r=>{
  const issues=[],add=(code,field,message,extra={})=>issues.push({code,field,message,observed:r[field],...extra});
  for(const f of ['invoice_number','customer_tax_id','tax_code','currency'])if(!String(r[f]??'').trim())add('missing_field',f,'Required demo field missing');
  if(!(typeof r.total==='number'&&Number.isFinite(r.total)&&r.total>0))add('invalid_total','total','Positive invoice total required by demo rule');
  if(r.country==='PT'&&!['PT-IVA6','PT-IVA13','PT-IVA23','PT-EXEMPT'].includes(r.tax_code))add('unknown_tax_code','tax_code','Not in configured fictional tax-code list');
  const dup=duplicate(r);if(dup.length)add('duplicate_invoice','invoice_number','Matching invoice number and customer ID',{related_ids:dup});
  return {invoice_id:r.id,status:issues.length?'blocked':'valid',issues,rule_version:'demo-1.1',scope:'structural checks only'};
 };
 function call(name,args={}){
  if(!args||typeof args!=='object'||Array.isArray(args))throw Error('Invalid arguments');
  const spec=tools.find(t=>t.name===name);if(!spec)throw Error('Unknown or unavailable tool');
  if(Object.keys(args).some(k=>!Object.hasOwn(spec.inputSchema.properties,k)))throw Error('Unexpected argument');
  if(spec.inputSchema.required.some(k=>!Object.hasOwn(args,k)))throw Error('Missing required argument');
  if(args.text!==undefined&&(typeof args.text!=='string'||args.text.length>160))throw Error('Invalid search');
  if(args.limit!==undefined&&(!Number.isInteger(args.limit)||args.limit<1||args.limit>100))throw Error('Invalid limit');
  if(name==='get_capabilities')return {adapter:'fictional-sandbox',mode:'read-only and dry-run',production_connected:false,real_writes:false,tenant:'demo-tenant',approval:'Browser simulation only; external ERP approval not implemented',tools:tools.map(t=>t.name)};
  if(name==='search_invoices'){const q=(args.text||'').toLowerCase();return {invoices:structuredClone(records.filter(r=>Object.values(r).some(v=>String(v).toLowerCase().includes(q))).slice(0,args.limit||25))};}
  if(name==='get_audit_history')return {scope:'sandbox session, not a durable audit log',events:structuredClone(audit.slice(-(args.limit||50)).reverse())};
  const domainResult=domain(name);if(domainResult!==undefined)return structuredClone(domainResult);
  const r=row(args.invoice_id);
  if(name==='get_invoice')return {invoice:structuredClone(r)};
  if(name==='validate_invoice'||name==='explain_rejection')return {...validate(r), explanation:'Configured demo rules only; a professional must verify accounting and tax treatment.'};
  if(name==='detect_duplicate_invoice')return {invoice_id:r.id,matching_ids:duplicate(r),criterion:'same nonempty customer ID and invoice number'};
  if(name==='prepare_correction'){
   if(r.status!=='draft')throw Error('Only draft invoices can be corrected in the sandbox');
   const c=args.changes;if(!c||typeof c!=='object'||Array.isArray(c)||!Object.keys(c).length)throw Error('Changes required');
   for(const [k,v] of Object.entries(c)){if(!Object.hasOwn(fields,k))throw Error('Unsupported field: '+k);if(k==='total'?!(typeof v==='number'&&Number.isFinite(v)&&v>0&&v<=10000000):!(typeof v==='string'&&v.trim().length>0&&v.length<=fields[k].maxLength||k==='currency'&&typeof v==='string'&&/^[A-Z]{3}$/.test(v)))throw Error('Invalid value: '+k);}
   if(c.currency&&!/^[A-Z]{3}$/.test(c.currency))throw Error('Invalid currency');
   return {invoice_id:r.id,before:Object.fromEntries(Object.keys(c).map(k=>[k,r[k]??null])),after:structuredClone(c),validation_before:validate(r),validation_after:validate({...r,...c}),status:'dry_run',approval_required:true,real_write:false};
  }
 }
 function prepare(args){const p=call('prepare_correction',args),proposal_id=crypto.randomUUID();const proposal={...p,proposal_id,status:'awaiting_review',snapshot:JSON.stringify(row(p.invoice_id))};proposals.set(proposal_id,proposal);audit.push({event:'prepared',proposal_id,invoice_id:p.invoice_id,at:new Date().toISOString()});return structuredClone(proposal);}
 function decide(proposal_id,accept){const p=proposals.get(proposal_id);if(!p||p.status!=='awaiting_review')throw Error('Proposal unavailable');const r=row(p.invoice_id);if(JSON.stringify(r)!==p.snapshot)throw Error('Invoice changed; prepare again');if(accept&&validate({...r,...p.after}).status!=='valid')throw Error('Unresolved validation issues');p.status=accept?'simulated_applied':'rejected';if(accept)Object.assign(r,p.after);audit.push({event:p.status,proposal_id,invoice_id:r.id,at:new Date().toISOString()});return {proposal_id,status:p.status,real_write:false};}
 return {call,prepare,decide};
}
