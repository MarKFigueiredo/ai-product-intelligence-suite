'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),crypto=require('node:crypto'),path=require('node:path');
for(const edition of ['public','private']){
 const base=path.resolve(__dirname,'..',edition,'product','evaluation'), E=require(path.join(base,'engine.js')), raw=fs.readFileSync(path.join(base,'benchmark.json')), b=JSON.parse(raw),hash=crypto.createHash('sha256').update(raw).digest('hex');
 const a=E.validate(b,E.baseline(b,hash,'a'),hash);
 const reviews=a.candidates.map((c,i)=>({semantic:i===2?'partial':i===6?'unsupported':'supported',decision:i===2?'correct':i===6?'reject':'accept',reason:'Synthetic reviewer rationale',corrected:i===2?b.source[2].text:'',gold:i===2||i===6?[]:[b.gold[i].id]}));
 let m=E.metrics(b,a,reviews,1234);
 assert.deepEqual([m.n,m.exact,m.unsupported,m.partial,m.covered,m.accepted,m.corrected,m.rejected],[7,6,1,1,5,5,1,1]);
 assert.equal(m.unsupported_accepted,0);assert.equal(m.supported,5);assert.throws(()=>E.metrics(b,a,reviews.slice(1),1234),/incomplete/);
 assert.throws(()=>E.adjudicate(b,a.candidates[2],{...reviews[2],decision:'accept'}),/Accept/);
 assert.throws(()=>E.adjudicate(b,a.candidates[6],{...reviews[6],gold:['G5']}),/coverage/);
 assert.throws(()=>E.adjudicate(b,a.candidates[0],{...reviews[0],gold:['G2']}),/paragraph/);
 assert.throws(()=>E.validate(b,{...a,benchmark_sha256:'wrong'},hash),/Invalid run/);
 assert.throws(()=>E.validate(b,{...a,latency_ms:-1},hash),/latency/);
 let empty=E.metrics(b,{...a,candidates:[]},[],100);assert.equal(empty.covered,0);assert.equal(empty.n,0);
 let duplicate=E.metrics(b,{...a,candidates:[a.candidates[0],a.candidates[0]]},[reviews[0],reviews[0]],100);assert.equal(duplicate.covered,1);
 assert.equal(E.citation(b,{paragraph:'P2',quote:b.source[0].text}),false);
 console.log(edition+' evaluation metrics, validation and gold de-duplication passed');
}
