/** Synthetic-first financial controls. No posting, no automatic approval, no financial advice. */
export const CONTROL_VERSION='erp-controls-v1';
const scales={EUR:2,USD:2,GBP:2,JPY:0,KWD:3};
const own=(o,k)=>Object.hasOwn(o,k);
export function minor(value,currency){
 if(!own(scales,currency)||typeof value!=='string'||! /^-?\d{1,12}(\.\d{1,3})?$/.test(value))throw Error('invalid_amount_or_currency');
 const s=scales[currency],negative=value.startsWith('-'),[whole,fraction='']=value.replace(/^-/,'').split('.');
 if(fraction.length>s)throw Error('invalid_currency_precision');
 const n=BigInt(whole)*10n**BigInt(s)+BigInt((fraction+'0'.repeat(s)).slice(0,s)||'0');
 return negative?-n:n;
}
const day=d=>{if(typeof d!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(d))throw Error('invalid_date');const t=Date.parse(d+'T00:00:00Z');if(!Number.isFinite(t)||new Date(t).toISOString().slice(0,10)!==d)throw Error('invalid_date');return t/86400000;};
const record=r=>{if(!r||typeof r.id!=='string'||!r.id||r.id.length>120||typeof r.company!=='string'||!r.company||!own(scales,r.currency))throw Error('invalid_record');return r;};
const checkIds=rows=>{if(!Array.isArray(rows)||rows.length>50)throw Error('invalid_rows');const ids=new Set();for(const r of rows){record(r);if(ids.has(r.id))throw Error('duplicate_evidence_id');ids.add(r.id);}};
const finding=(code,evidence,message)=>({code,severity:'review',evidence,message});
const result=(control,status,records,findings,details={})=>({version:CONTROL_VERSION,control,status,review:{findings,decision:'human_review_required',write_enabled:false},records,details,complete_population:false,write_enabled:false});
export function reconcileBank({bank,ledger}){
 checkIds(bank);checkIds(ledger);checkIds([...bank,...ledger]);if(bank.length!==1)throw Error('one_bank_item_required');
 const b=bank[0],amount=minor(b.amount,b.currency),bd=day(b.date);if(amount===0n||typeof b.reference!=='string'||!b.reference)throw Error('invalid_bank_item');
 const comparable=[];const exclusions={scope:0,currency:0,amount:0,date:0,reference:0,already_matched:0};
 for(const l of ledger){
  const n=minor(l.amount,l.currency),ld=day(l.date);
  if(l.company!==b.company){exclusions.scope++;continue;}
  if(l.currency!==b.currency){exclusions.currency++;continue;}
  if(n!==amount){exclusions.amount++;continue;}
  if(Math.abs(ld-bd)>3){exclusions.date++;continue;}
  if(l.reference!==b.reference){exclusions.reference++;continue;}
  if(l.reconciled!==false){exclusions.already_matched++;continue;}
  comparable.push(l);
 }
 const rows=[...bank,...ledger],ids=[b.id,...comparable.map(l=>l.id)];
 if(comparable.length===1)return result('bank','candidate',rows,[],{candidate_ids:[comparable[0].id],exclusions,reason:'One exact signed amount, currency, company and reference within three days; human confirmation required.'});
 if(comparable.length>1)return result('bank','ambiguous',rows,[finding('AMBIGUOUS_BANK_MATCH',ids,'Multiple eligible candidates; no automatic match.')],{candidate_ids:comparable.map(x=>x.id),exclusions});
 return result('bank','unmatched',rows,[finding('NO_ELIGIBLE_BANK_MATCH',[b.id],'No eligible candidate in this sample; this is not proof of missing posting.')],{candidate_ids:[],exclusions});
}
export function checkJournal({lines}){
 checkIds(lines);if(lines.length<2)throw Error('journal_requires_lines');
 const a=lines[0],badScope=lines.some(l=>l.company!==a.company||l.currency!==a.currency),ids=lines.map(r=>r.id);
 if(badScope)return result('journal','blocked',lines,[finding('MIXED_JOURNAL_SCOPE',ids,'Do not net companies or currencies.')]);
 let debit=0n,credit=0n;
 for(const l of lines){const d=minor(l.debit,l.currency),c=minor(l.credit,l.currency);if(d<0n||c<0n||(d>0n)===(c>0n))return result('journal','blocked',lines,[finding('INVALID_DEBIT_CREDIT',[l.id],'Each sample line must have a positive debit or credit, not both.')]);debit+=d;credit+=c;}
 const details={currency:a.currency,debit_minor:debit.toString(),credit_minor:credit.toString(),difference_minor:(debit-credit).toString()};
 return debit===credit?result('journal','balanced',lines,[],details):result('journal','unbalanced',lines,[finding('JOURNAL_IMBALANCE',ids,'Sample debit and credit totals differ.')],details);
}
export function matchPurchase({bill,order,receipt}){
 const rows=[bill,order,...(receipt?[receipt]:[])];checkIds(rows);const ids=rows.map(r=>r.id);
 if(rows.some(r=>r.company!==bill.company||r.currency!==bill.currency||r.item!==bill.item||r.purchase_line!==bill.purchase_line))return result('purchase','blocked',rows,[finding('PURCHASE_SCOPE_MISMATCH',ids,'Company, currency, item and purchase line must agree.')]);
 if(!receipt)return result('purchase','blocked',rows,[finding('RECEIPT_MISSING',ids,'No receipt supplied; do not approve the bill.')]);
 if(rows.some(r=>!Number.isSafeInteger(r.quantity)||r.quantity<=0||r.amount_basis!=='net_excluding_tax'))return result('purchase','blocked',rows,[finding('INVALID_PURCHASE_BASIS',ids,'Positive whole quantities and known net amount basis are required in this prototype.')]);
 const b=minor(bill.net_amount,bill.currency),o=minor(order.net_amount,order.currency);if(b<=0n||o<=0n)throw Error('invalid_purchase_amount');
 const findings=[];
 if(bill.quantity>order.quantity||bill.quantity>receipt.quantity)findings.push(finding('QUANTITY_VARIANCE',ids,'Bill quantity exceeds ordered or received quantity.'));
 if(b*BigInt(order.quantity)!==o*BigInt(bill.quantity))findings.push(finding('UNIT_PRICE_VARIANCE',[bill.id,order.id],'Bill and purchase order net unit prices differ (exact ratio).'));
 return result('purchase',findings.length?'exception':'candidate',rows,findings,{invoice_net_minor:b.toString(),order_net_minor:o.toString(),currency:bill.currency});
}
const bank=(id,amount,extra={})=>({id,company:'DEMO-CO',currency:'EUR',date:'2026-12-20',reference:'DEMO-REF',amount,reconciled:false,...extra});
const line=(id,debit,credit,extra={})=>({id,company:'DEMO-CO',currency:'EUR',debit,credit,...extra});
const po=(id,quantity,net_amount,extra={})=>({id,company:'DEMO-CO',currency:'EUR',item:'DEMO-ITEM',purchase_line:'DEMO-L1',quantity,net_amount,amount_basis:'net_excluding_tax',...extra});
const specs=[
 ['bank-exact','bank','candidate',[],(n)=>({bank:[bank('BANK-1',n)],ledger:[bank('LEDGER-1',n)]})],
 ['bank-ambiguous','bank','ambiguous',['AMBIGUOUS_BANK_MATCH'],n=>({bank:[bank('BANK-1',n)],ledger:[bank('LEDGER-1',n),bank('LEDGER-2',n)]})],
 ['bank-currency','bank','unmatched',['NO_ELIGIBLE_BANK_MATCH'],n=>({bank:[bank('BANK-1',n)],ledger:[bank('LEDGER-1',n,{currency:'USD'})]})],
 ['bank-company','bank','unmatched',['NO_ELIGIBLE_BANK_MATCH'],n=>({bank:[bank('BANK-1',n)],ledger:[bank('LEDGER-1',n,{company:'OTHER-DEMO'})]})],
 ['bank-date','bank','unmatched',['NO_ELIGIBLE_BANK_MATCH'],n=>({bank:[bank('BANK-1',n)],ledger:[bank('LEDGER-1',n,{date:'2026-12-25'})]})],
 ['bank-reference','bank','unmatched',['NO_ELIGIBLE_BANK_MATCH'],n=>({bank:[bank('BANK-1',n)],ledger:[bank('LEDGER-1',n,{reference:'OTHER'})]})],
 ['bank-reuse','bank','unmatched',['NO_ELIGIBLE_BANK_MATCH'],n=>({bank:[bank('BANK-1',n)],ledger:[bank('LEDGER-1',n,{reconciled:true})]})],
 ['bank-direction','bank','unmatched',['NO_ELIGIBLE_BANK_MATCH'],n=>({bank:[bank('BANK-1',n)],ledger:[bank('LEDGER-1','-'+n)]})],
 ['journal-balanced','journal','balanced',[],n=>({lines:[line('GL-1',n,'0'),line('GL-2','0',n)]})],
 ['journal-imbalance','journal','unbalanced',['JOURNAL_IMBALANCE'],n=>({lines:[line('GL-1',n,'0'),line('GL-2','0','0.01')]})],
 ['journal-mixed','journal','blocked',['MIXED_JOURNAL_SCOPE'],n=>({lines:[line('GL-1',n,'0'),line('GL-2','0',n,{currency:'USD'})]})],
 ['journal-invalid','journal','blocked',['INVALID_DEBIT_CREDIT'],n=>({lines:[line('GL-1',n,n),line('GL-2','0',n)]})],
 ['purchase-exact','purchase','candidate',[],n=>({bill:po('BILL-1',2,n),order:po('PO-1',2,n),receipt:po('RECEIPT-1',2,null)})],
 ['purchase-quantity','purchase','exception',['QUANTITY_VARIANCE'],n=>({bill:po('BILL-1',2,n),order:po('PO-1',2,n),receipt:po('RECEIPT-1',1,null)})],
 ['purchase-variance','purchase','exception',['UNIT_PRICE_VARIANCE'],n=>({bill:po('BILL-1',2,n),order:po('PO-1',2,'0.02'),receipt:po('RECEIPT-1',2,null)})],
 ['purchase-missing','purchase','blocked',['RECEIPT_MISSING'],n=>({bill:po('BILL-1',2,n),order:po('PO-1',2,n),receipt:null})],
];
const runners={bank:reconcileBank,journal:checkJournal,purchase:matchPurchase};
const cases=Object.fromEntries(specs.flatMap(([id,control,status,codes,make])=>Array.from({length:8},(_,i)=>{const n=(10+i*7)+'.'+String(i*11).padStart(2,'0');return [id+'-'+(i+1),{id:id+'-'+(i+1),scenario:id,control,expected:{status,codes},input:make(n)}]})));
export const controlCatalog=()=>specs.map(([id,control,status])=>({id:id+'-1',scenario:id,control,expected_status:status}));
export function runControlCase(id){if(!own(cases,id))throw Error('unknown_control_case');const c=cases[id];const data=runners[c.control](structuredClone(c.input));return {...data,case_id:id,source:'synthetic_fixture'};}
export function runControlBenchmark(){const results=Object.values(cases).map(c=>{const r=runControlCase(c.id),actual={status:r.status,codes:r.review.findings.map(f=>f.code)};return {id:c.id,scenario:c.scenario,control:c.control,expected:c.expected,actual,passed:JSON.stringify(c.expected)===JSON.stringify(actual)};});return {version:CONTROL_VERSION,kind:'deterministic_synthetic_regression',total:results.length,passed:results.filter(x=>x.passed).length,results};}
