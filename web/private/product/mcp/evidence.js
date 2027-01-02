/** Canonical, source-linked ERP evidence; deterministic checks, not accounting advice. */
export const MAPPING_VERSION='erp-evidence-v1';
const profile={
 'sage-x3':{kind:'party',id:'code',fields:{active:'isActive'}},
 'sage-intacct':{kind:'receivable_invoice',id:'key',fields:{number:'invoiceNumber',date:'invoiceDate',due_date:'dueDate',currency:'currency.txnCurrency',status:'state'}},
 'business-central':{kind:'receivable_invoice',id:'id',fields:{number:'number',date:'invoiceDate',due_date:'dueDate',currency:'currencyCode',gross_amount:'totalAmountIncludingTax',status:'status'}},
 'dynamics-finance':{kind:'party',id:'CustomerAccount',fields:{company:'dataAreaId'}},
 'sap-s4':{kind:'billing_document',id:'BillingDocument',fields:{company:'CompanyCode',currency:'TransactionCurrency',net_amount:'TotalNetAmount'}},
 'netsuite':{kind:'invoice',id:'id',fields:{number:'tranId',date:'tranDate',gross_amount:'total',status:'status.refName',currency_reference:'currency.refName'}},
 'oracle-fusion':{kind:'receivable_invoice',id:'CustomerTransactionId',fields:{number:'TransactionNumber',date:'TransactionDate',currency:'InvoiceCurrencyCode',status:'InvoiceStatus'}},
 'quickbooks-online':{kind:'receivable_invoice',id:'Id',fields:{number:'DocNumber',date:'TxnDate',due_date:'DueDate',currency:'CurrencyRef.value',gross_amount:'TotalAmt'}},
 'acumatica':{kind:'sales_order',id:'id',fields:{number:'OrderNbr.value',currency:'CurrencyID.value',gross_amount:'OrderTotal.value',status:'Status.value'}},
 'xero':{kind:'receivable_invoice',id:'InvoiceID',fields:{number:'InvoiceNumber',currency:'CurrencyCode',gross_amount:'Total',status:'Status'}},
 'primavera-v10':{kind:'party',id:'Cliente',fields:{}},
 'cargowise':{kind:'transaction_header',id:'reference',fields:{number:'document_number',company:'company',date:'document_date',currency:'currency',gross_amount:'gross_amount',status:'status'}}
};
export const evidenceCatalog=()=>Object.entries(profile).map(([connector,p])=>({connector,...p}));
const own=(o,k)=>Object.hasOwn(o,k);
const decimal=v=>{if(typeof v==='number'&&!Number.isSafeInteger(v)&&(!Number.isFinite(v)||Math.abs(v)>=1e12))return null;if(typeof v!=='number'&&typeof v!=='string')return null;const s=String(v);return /^-?\d{1,15}(\.\d{1,8})?$/.test(s)?s:null};
const date=v=>{if(typeof v!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(v))return null;const d=new Date(v+'T00:00:00Z');return Number.isFinite(d.getTime())&&d.toISOString().slice(0,10)===v?v:null};
const currency=v=>typeof v==='string'&&/^[A-Z]{3}$/.test(v)?v:null;
const str=v=>typeof v==='string'&&v.trim()&&v.length<=200?v:typeof v==='number'&&Number.isSafeInteger(v)?String(v):null;
function fieldValue(key,value){
 if(key==='currency')return currency(value);
 if(['date','due_date'].includes(key))return date(value);
 if(key.endsWith('_amount'))return decimal(value);
 if(key==='active')return typeof value==='boolean'?value:null;
 return str(value);
}
export function normalizeEvidence(batch){
 const {connector,records,source}=batch||{};if(!own(profile,connector)||!Array.isArray(records)||records.length>20||!['provider_read','synthetic_fixture'].includes(source))throw Error('invalid_evidence_batch');
 const p=profile[connector];
 const out=records.map((r,index)=>{
  if(!r||typeof r!=='object'||Array.isArray(r)||str(r.id)===null)throw Error('invalid_evidence_record');
  const id=str(r.id),evidence_id=connector+':'+index+':'+encodeURIComponent(id);
  const fields={},provenance={id:{source_field:p.id,record_id:id}};
  const missing=[],invalid=[];
  for(const [k,v] of Object.entries(p.fields)){const raw=r[k];fields[k]=fieldValue(k,raw);if(fields[k]!==null)provenance[k]={source_field:v,record_id:id};else if(raw===undefined||raw===null||raw==='')missing.push(k);else invalid.push(k);}
  const unavailable=['number','date','due_date','currency','gross_amount','net_amount','status','company','active'].filter(k=>!own(p.fields,k));
  return {evidence_id,id,connector,kind:p.kind,fields,provenance,missing,invalid,unavailable};
 });
 return {version:MAPPING_VERSION,connector,source,records:out,count:out.length,complete_population:false,write_enabled:false};
}
export function reviewEvidence(batch){
 const findings=[];const emit=(code,severity,evidence,message)=>findings.push({code,severity,evidence,message});
 const seen=new Map(),numbers=new Map();
 for(const r of batch.records){
  const f=r.fields,ref=r.evidence_id;
  if(seen.has(r.id))emit('REPEATED_SOURCE_ID','review',[seen.get(r.id),ref],'Repeated identifier in this batch; investigate before deduplication.');else seen.set(r.id,ref);
  if(f.number&&r.kind!=='party'){const k=JSON.stringify([f.company??null,f.number]);if(numbers.has(k)&&numbers.get(k).id!==r.id)emit('REPEATED_DOCUMENT_NUMBER','review',[numbers.get(k).evidence_id,ref],'Potential duplicate document number in this batch; not a confirmed duplicate.');else numbers.set(k,r);}
  if(f.date&&f.due_date&&f.due_date<f.date)emit('DUE_BEFORE_DOCUMENT','review',[ref],'Due date precedes document date.');
  if(r.invalid.length)emit('INVALID_FIELD_FORMAT','review',[ref],'Unusable mapped fields: '+r.invalid.join(', ')+'.');
  if(r.missing.length)emit('MISSING_MAPPED_FIELD','information',[ref],'Mapped but absent fields: '+r.missing.join(', ')+'.');
  for(const k of ['gross_amount','net_amount'])if(f[k]!==undefined&&f[k]!==null&&!f.currency)emit('AMOUNT_CURRENCY_UNCONFIRMED','review',[ref],'Amount is not comparable without a confirmed ISO-style currency code.');
 }
 if(!batch.records.length)emit('EMPTY_BOUNDED_SAMPLE','information',[],'No records in this bounded response; this does not establish an empty ledger.');
 return {version:MAPPING_VERSION,source:batch.source,connector:batch.connector,record_count:batch.count,findings,review_count:findings.filter(f=>f.severity==='review').length,decision:'human_review_required',write_enabled:false,limitations:['Only a bounded sample was assessed.','No automatic posting, accounting classification, or legal compliance finding.','Net/gross amounts and currency references are not interchangeable.','No ledger completeness, cross-company reconciliation or confirmed duplicate is inferred.']};
}
// Deliberately projected synthetic samples; not captured vendor responses.
export const DEMO_PROJECTED=Object.freeze({
 'sage-x3':[{id:'X3-DEMO-001',active:true},{id:'X3-DEMO-001',active:false}],
 'sage-intacct':[{id:'9001',number:'INT-DEMO-001',date:'2026-12-20',due_date:'2026-12-01',currency:'USD',status:'draft'},{id:'9002',number:'INT-DEMO-001',date:'2026-12-20',due_date:'2027-01-20',currency:'USD',status:'draft'}],
 'business-central':[{id:'bc-demo-1',number:'BC-DEMO-001',date:'2026-12-20',due_date:'2027-01-20',currency:'EUR',gross_amount:'123.45',status:'Draft'},{id:'bc-demo-2',number:'BC-DEMO-002',date:'2026-02-30',due_date:'2027-01-20',currency:'EUR',gross_amount:'12.20',status:'Draft'}],
 'dynamics-finance':[{id:'FO-DEMO-001',company:'DEMO'},{id:'FO-DEMO-002',company:'DEMO'}],
 'sap-s4':[{id:'SAP-DEMO-001',company:'DEMO',currency:'EUR',net_amount:'100.00'},{id:'SAP-DEMO-002',company:'DEMO',currency:null,net_amount:'50.00'}],
 'netsuite':[{id:'7001',number:'NS-DEMO-001',date:'2026-12-20',gross_amount:'115.25',status:'Open',currency_reference:'US Dollar'}],
 'oracle-fusion':[{id:'8001',number:'FUSION-DEMO-001',date:'2026-12-20',currency:'EUR',status:'Incomplete'},{id:'8002',number:'FUSION-DEMO-002',date:'2026-12-21',currency:'EUR',status:null}],
 'quickbooks-online':[{id:'601',number:'QBO-DEMO-01',date:'2026-12-20',due_date:'2027-01-20',currency:'USD',gross_amount:'100.00'}],
 'acumatica':[{id:'ac-demo-1',number:'AC-DEMO-01',currency:'USD',gross_amount:'50.00',status:'Open'}],
 'xero':[{id:'xero-demo-1',number:'XR-DEMO-01',currency:'EUR',gross_amount:'42.00',status:'AUTHORISED'}],
 'primavera-v10':[{id:'PRIM-DEMO-01'}],
 'cargowise':[{id:'cw-demo-1',number:'CW-DEMO-01',company:'DEMO',date:'2026-12-20',currency:'EUR',gross_amount:'120.00',status:'posted'}]
});
export function demoEvidence(id){if(!own(DEMO_PROJECTED,id))throw Error('unknown_connector');const batch=normalizeEvidence({connector:id,source:'synthetic_fixture',records:DEMO_PROJECTED[id]});return {batch,review:reviewEvidence(batch)};}
