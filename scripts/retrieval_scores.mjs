/** Score every AI Act passage for every question: the site's own BM25 and the Universal Sentence Encoder.
 * node scripts/retrieval_scores.mjs PASSAGES.json QUESTIONS.json SCORES.json MODULES_DIR */
import fs from 'node:fs';
import {createRequire} from 'node:module';
import path from 'node:path';
import {retrieve} from '../web/server/ai-runtime.mjs';
const [passagesFile,questionsFile,output,modules]=process.argv.slice(2);
const load=createRequire(path.resolve(modules,'package.json'));
const {initModel}=load('@energetic-ai/embeddings'),{modelSource}=load('@energetic-ai/model-embeddings-en');
const passages=JSON.parse(fs.readFileSync(passagesFile)),questions=JSON.parse(fs.readFileSync(questionsFile)).questions.map(q=>q.question);
const bm25=questions.map(q=>{const s=new Map(retrieve(passages,q,[],1).ranking.map(r=>[r.id,r.score]));return passages.map(p=>s.get(p.id))});
const model=await initModel(modelSource),embed=async texts=>{const out=[];for(let i=0;i<texts.length;i+=16)out.push(...await model.embed(texts.slice(i,i+16)));return out};
const P=await embed(passages.map(p=>p.text)),Q=await embed(questions),cos=(a,b)=>{let d=0,x=0,y=0;for(let i=0;i<a.length;i++){d+=a[i]*b[i];x+=a[i]**2;y+=b[i]**2}return d/Math.sqrt(x*y)};
fs.writeFileSync(output,JSON.stringify({bm25,sentence_encoder:Q.map(q=>P.map(p=>cos(q,p)))}));
