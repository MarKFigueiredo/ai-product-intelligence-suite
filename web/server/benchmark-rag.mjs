/** Frozen synthetic retrieval comparison; not a semantic/holdout quality claim. */
import fs from 'node:fs';
import {chunkDocuments,retrieve} from './ai-runtime.mjs';
const topics=[
 ['invoice','date','export','override'],['shipment','identifier','dispatch','exception'],['licence','expiry','renewal','extension'],
 ['contract','deadline','delivery','amendment'],['payment','reference','settlement','waiver'],['records','retention','deletion','approval'],
 ['access','permission','login','revocation'],['audit','signature','report','correction'],['storage','coverage','forecast','limitation'],['tax','rate','submission','exemption']
];
const toks=s=>new Set(s.toLowerCase().match(/[a-z0-9]+/g)||[]);
function overlap(chunks,query,limit){const q=toks(query);return chunks.map(c=>({id:c.id,score:[...toks(c.text)].filter(t=>q.has(t)).length})).filter(c=>c.score>0).sort((a,b)=>b.score-a.score||a.id.localeCompare(b.id)).slice(0,limit).map(c=>c.id);}
let results=[];
for(let i=0;i<topics.length;i++){
 const [a,b,c,d]=topics[i];
 const docs=[{id:'D1',text:'Fictional registry heading.\n\nThe '+a+' '+b+' must be recorded before '+c+'.'},
 {id:'D2',text:'Fictional change notice.\n\nAn authorised '+d+' changes the '+b+' requirement for '+a+'.'},
 {id:'D3',text:'Fictional index: '+a+' '+b+' '+c+' '+d+' '+a+' '+b+' '+c+'; references only, no underlying record.'},
 {id:'D4',text:'Fictional cafeteria: sandwiches and coffee.'}];
 // Rotate IDs across topics to avoid tie-breaking favouring reference documents.
 const ids=docs.map((d,j)=>'X'+((i+j)%4+1));const rotated=docs.map((d,j)=>({...d,id:ids[j]}));
 const chunks=await chunkDocuments(rotated);
 for(const [kind,query,ref] of [['explicit',a+' '+b+' '+c+' requirement',[ids[0]+'#1']],['exception',a+' '+b+' '+d+' changes',[ids[1]+'#1']],['no-match','astronomical nebula telescope',[]]]){
  const k=2,base=overlap(chunks,query,k),rank=retrieve(chunks,query,[],k).selected.map(x=>x.id);
  results.push({id:'Q'+(i+1)+'-'+kind,kind,query,reference:ref,index_distractor:ids[2],overlap:base,bm25:rank,bm25_at4:retrieve(chunks,query,[],4).selected.map(x=>x.id)});
 }
}
function metrics(key){const pos=results.filter(r=>r.reference.length),neg=results.filter(r=>!r.reference.length);
 return {recall_at_2:pos.reduce((a,r)=>a+Number(r[key].includes(r.reference[0])),0)/pos.length,
 distractor_at_2:pos.filter(r=>r[key].includes(r.index_distractor)).length/pos.length,
 no_match_abstention:neg.filter(r=>r[key].length===0).length/neg.length};}
const summary={suite:'fictional-chunk-retrieval-v1',queries:results.length,positive_queries:20,negative_queries:10,overlap:metrics('overlap'),bm25:metrics('bm25'),bm25_at4:{recall:results.filter(r=>r.reference.length).filter(r=>r.bm25_at4.includes(r.reference[0])).length/20,index_distractor_rate:results.filter(r=>r.reference.length).filter(r=>r.bm25_at4.includes(r.index_distractor)).length/20},results,limitations:'Authored synthetic topics; competitive index distractors, lexical no-match controls. No semantic entailment or independent holdout.'};
if(process.argv[2])fs.writeFileSync(process.argv[2],JSON.stringify(summary,null,2)+'\n');
console.log(JSON.stringify({queries:summary.queries,overlap:summary.overlap,bm25:summary.bm25},null,2));
