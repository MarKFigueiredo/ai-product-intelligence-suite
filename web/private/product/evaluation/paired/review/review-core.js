(function(root,factory){const v=factory();if(typeof module==="object")module.exports=v;else root.CorpusReview=v})(typeof globalThis!=="undefined"?globalThis:this,()=>{
"use strict";
const support=["supported","over_scope","unsupported"],action=["accept","reject","correct"];
function completed(item){
 const d=item.candidate_decisions,m=item.missed_reference_ids;
 return Array.isArray(d)&&d.length===item.candidates.length&&new Set(d.map(x=>x.index)).size===d.length&&d.every(x=>Number.isInteger(x.index)&&x.index>=0&&x.index<d.length&&support.includes(x.support)&&action.includes(x.action)&&typeof x.rationale==="string"&&x.rationale.trim()&&x.rationale.length<=2000)&&Array.isArray(m)&&new Set(m).size===m.length&&m.every(id=>item.reference.some(g=>g.id===id))&&Number.isFinite(item.review_seconds)&&item.review_seconds>=0&&item.review_seconds<=86400;
}
function validate(p){
 const str=(s,max)=>typeof s==="string"&&s.length<=max;
 if(!p||p.schema!==1||p.suite!=="synthetic-obligation-100-v1"||!Array.isArray(p.items)||p.items.length<1||p.items.length>300)throw Error("Invalid corpus packet.");
 const ids=new Set();
 for(const x of p.items){
  if(!x||!str(x.id,64)||ids.has(x.id)||!Array.isArray(x.source)||x.source.length!==1||!Array.isArray(x.reference)||x.reference.length>2||!Array.isArray(x.candidates)||x.candidates.length>50)throw Error("Invalid case.");
  ids.add(x.id);
  if(x.source.some(s=>!str(s.id,30)||!str(s.text,3000))||x.reference.some(g=>!str(g.id,40)||!str(g.criterion,3000)||!str(g.paragraph,30))||x.candidates.some(c=>!str(c.claim,3000)||!str(c.quote,3000)||!str(c.paragraph,30)))throw Error("Invalid candidate fields.");
  if(x.review_seconds!==null&&!completed(x))throw Error("Invalid completed decision.");
  if(x.review_seconds===null&&(!Array.isArray(x.candidate_decisions)||x.candidate_decisions.length||!Array.isArray(x.missed_reference_ids)||x.missed_reference_ids.length))throw Error("Invalid incomplete checkpoint.");
 }
 return p;
}
return {validate,completed,support,action};
});
