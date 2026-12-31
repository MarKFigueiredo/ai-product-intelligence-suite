/* Evaluation protocol 1.0: deterministic quote matching, human semantic labels. */
(function(root,factory){const e=factory();if(typeof module==='object')module.exports=e;else root.EvalEngine=e})(typeof globalThis!=='undefined'?globalThis:this,()=>{
'use strict';
const protocol='1.0.0', modes=['manual','simulation','local-rule','api-import'];
const str=(x,max)=>typeof x==='string'&&x.length<=max;
function citation(bench,c){const p=bench.source.find(p=>p.id===c.paragraph);return !!(p&&typeof c.quote==='string'&&c.quote.trim()&&p.text.includes(c.quote))}
function validate(bench,run,hash){
 if(!run||run.schema!==1||run.benchmark!==bench.id||run.benchmark_sha256!==hash||run.protocol!==protocol||!modes.includes(run.mode)||!str(run.model,150)||!run.model.trim()||!str(run.version,150)||!run.version.trim()||!Array.isArray(run.candidates)||run.candidates.length>100)throw Error('Invalid run or different benchmark/protocol version.');
 if(run.latency_ms!==null&&(!Number.isFinite(run.latency_ms)||run.latency_ms<0||run.latency_ms>86400000))throw Error('Invalid latency.');
 const candidates=run.candidates.map(c=>{if(!c||!str(c.claim,3000)||!c.claim.trim()||!str(c.paragraph,30)||!str(c.quote,3000))throw Error('Invalid candidate.');return {claim:c.claim,paragraph:c.paragraph,quote:c.quote}});
 return {schema:1,benchmark:bench.id,benchmark_sha256:hash,protocol,mode:run.mode,model:run.model,version:run.version,latency_ms:run.latency_ms,candidates};
}
function adjudicate(bench,c,r){
 if(!r||!['supported','partial','unsupported'].includes(r.semantic)||!['accept','correct','reject'].includes(r.decision)||!str(r.reason,3000)||!r.reason.trim())throw Error('Every candidate needs semantic assessment, decision and rationale.');
 if(r.decision==='accept'&&(r.semantic!=='supported'||!citation(bench,c)))throw Error('Accept requires exact citation and fully supported scope.');
 if(r.decision==='correct'&&(!str(r.corrected,3000)||!r.corrected.trim()))throw Error('A correction requires revised wording.');
 const gold=Array.isArray(r.gold)?[...new Set(r.gold)]:[];
 if(gold.some(id=>!bench.gold.some(g=>g.id===id)))throw Error('Unknown reference item.');
 if(gold.length&&(r.semantic!=='supported'||!citation(bench,c)))throw Error('Original-output coverage requires fully supported scope and an exact citation.');
 if(gold.some(id=>bench.gold.find(g=>g.id===id).paragraph!==c.paragraph))throw Error('Reference mapping must match cited paragraph.');
 return {semantic:r.semantic,decision:r.decision,reason:r.reason.trim(),corrected:r.decision==='correct'?r.corrected.trim():'',gold};
}
function metrics(bench,run,reviews,reviewMs){
 if(run.candidates.length!==reviews.length||!Number.isFinite(reviewMs)||reviewMs<0)throw Error('Review incomplete.');
 const rs=reviews.map((r,i)=>adjudicate(bench,run.candidates[i],r)), n=rs.length, count=f=>rs.filter(f).length, exact=run.candidates.filter(c=>citation(bench,c)).length;
 const covered=new Set(rs.flatMap(r=>r.gold));
 return {n,exact,unsupported:count(r=>r.semantic==='unsupported'),unsupported_accepted:count(r=>r.semantic==='unsupported'&&r.decision==='accept'),partial:count(r=>r.semantic==='partial'),supported:count(r=>r.semantic==='supported'),accepted:count(r=>r.decision==='accept'),corrected:count(r=>r.decision==='correct'),rejected:count(r=>r.decision==='reject'),covered:covered.size,gold:bench.gold.length,review_ms:Math.round(reviewMs),latency_ms:run.latency_ms};
}
function baseline(bench,hash,variant){
 const all=bench.source.map((p,i)=>({claim:p.text,paragraph:p.id,quote:p.text}));
 let candidates,model;
 if(variant==='rules'){candidates=all;model='Local literal baseline'}
 else if(variant==='b'){candidates=all.slice(0,5);candidates[1]={...candidates[1],claim:'All configurations must preserve the journal identifier.'};model='Simulated profile B'}
 else{candidates=[...all,{claim:'The system must keep invoices forever.',paragraph:'P5',quote:'Invoices must be kept forever.'}];candidates[2]={...candidates[2],claim:'Every validation failure must block export with no override.'};model='Simulated profile A'}
 return {schema:1,benchmark:bench.id,benchmark_sha256:hash,protocol,mode:variant==='rules'?'local-rule':'simulation',model,version:'1.0.0',latency_ms:null,candidates};
}
return {protocol,citation,validate,adjudicate,metrics,baseline};
});
