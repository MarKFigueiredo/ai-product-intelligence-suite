const assert=require("node:assert/strict");
for(const edition of ["public","private"]){
 const r=require("../"+edition+"/product/evaluation/paired/review/review-core.js");
 const item={id:"test",source:[{id:"P1",text:"must act"}],reference:[{id:"C1",paragraph:"P1",criterion:"act"}],candidates:[{claim:"act",paragraph:"P1",quote:"must act"}],candidate_decisions:[],missed_reference_ids:[],review_seconds:null};
 const packet={schema:1,suite:"synthetic-obligation-100-v1",items:[item]};r.validate(packet);assert.equal(r.completed(item),false);
 item.candidate_decisions=[{index:0,support:"supported",action:"accept",rationale:"exact wording"}];item.review_seconds=1;assert.equal(r.completed(item),true);r.validate(packet);
 item.candidate_decisions[0].rationale="";assert.throws(()=>r.validate(packet));console.log(edition+": corpus review validation passed");
}
