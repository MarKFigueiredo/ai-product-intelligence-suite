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
 tool('get_capabilities','Describe adapter, data scope, approval boundary and limitations.',{})
];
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
