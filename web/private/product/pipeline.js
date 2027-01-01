'use strict';
// Local assistance, not inference. Every generated candidate retains its exact
// source span; the score is a rule strength, NOT a calibrated probability.
(function(g){
 const norm=s=>String(s??'').normalize('NFKC').trim().replace(/\s+/gu,' ').toLowerCase();
 // Word boundaries that also work after accented letters.
 const has=(words,s)=>new RegExp('(?<![\\p{L}])(?:'+words+')(?![\\p{L}])','iu').test(s);
 const DUTY='must|shall|(?:is|are) required|required to|cannot|can not|may not|devem?|dever(?:á|ão)|não podem?|não poder(?:á|ão)|obrigatóri[oa]s?';
 const ADVICE='should|recommended|expected to|recomenda-se|deveriam?';
 const OPTION='may|can|optional|optionally|podem?|poder(?:á|ão)|opcional(?:mente)?';
 /** What one sentence does: obligation, recommendation, permission or none. Wording only, not legal meaning. */
 function classify(sentence){return has(DUTY,sentence)?'obligation':has(ADVICE,sentence)?'recommendation':has(OPTION,sentence)?'permission':'none'}
 function sentences(source){return [...String(source??'').matchAll(/[^\n.!?;]+(?:[.!?;]+|$)|[^\n.!?;]+(?=\n)/gu)].map(m=>m[0].trim()).filter(Boolean)}
 /** Test ideas built from the sentence itself: show it, break it, and test the exception. */
 function draftTests(sentence){
  const body=sentence.replace(/[.!?;]+$/,'').trim(),[main,exception]=body.split(/\s+(?:unless|except when|except if|exceto se|salvo se|a menos que)\s+/iu);
  const m=main.match(/^(.*?)(?<![\p{L}])(must not|shall not|may not|cannot|can not|não devem?|não dever(?:á|ão)|não podem?|must|shall|(?:is|are) required to|devem?|dever(?:á|ão))(?![\p{L}])\s*(.+)$/iu);
  if(!m)return ['Show a case that follows the sentence.','Create a case that breaks it, and check that the problem is reported.'];
  const forbidden=/not|não/iu.test(m[2]),action=m[3].trim(),before=action.match(/^(.*)\s+(?:before|prior to|antes d[aeo]s?|antes de)\s+(.+)$/iu);
  const out=forbidden?['Show that this never happens: '+action+'.','Try to make it happen, and check that it is refused.']
   :['Show that this happens: '+action+'.',before?'Try to reach “'+before[2]+'” without it, and check that it is stopped.':'Create a case where it does not happen, and check that the problem is reported.'];
  if(exception)out.push('Test the exception on its own: '+exception+'.');
  return out;
 }
 function extract(source){
  const text=String(source??''); if(text.length>1000000)throw Error('Source exceeds the 1 MB extraction limit.');
  const result=[], seen=new Set();
  for(const m of text.matchAll(/[^\n.!?;]+(?:[.!?;]+|$)|[^\n.!?;]+(?=\n)/gu)){
   const quote=m[0].trim();if(!quote)continue;
   const kind=classify(quote),strong=kind==='obligation';if(!strong&&kind!=='recommendation')continue;
   const key=norm(quote);if(seen.has(key))continue;seen.add(key);
   const start=m.index+m[0].indexOf(quote);
   result.push({text:quote,quote,start,end:start+quote.length,score:strong?0.90:0.65,rule:strong?'Explicit obligation marker':'Recommendation marker — verify whether binding',method:'local-heuristic'});
   if(result.length>=100)break;
  }
  return result;
 }
 const current=(s,o)=>o.review==='accepted'&&o.sourceVersion===s.sourceVersion&&!!o.quote?.trim()&&s.source.includes(o.quote);
 const reqCurrent=(s,r)=>r.status==='confirmed'&&r.sourceVersion===s.sourceVersion&&s.obligations.some(o=>o.id===r.link&&current(s,o)&&o.revision===r.obligationRevision);
 const testCurrent=(s,t)=>t.sourceVersion===s.sourceVersion&&s.requirements.some(r=>r.id===t.link&&reqCurrent(s,r)&&r.revision===t.requirementRevision);
 function migrate(s){
  s.sourceVersion=Number.isSafeInteger(s.sourceVersion)&&s.sourceVersion>=1?s.sourceVersion:1;
  s.obligations.forEach(o=>{o.revision=Number.isSafeInteger(o.revision)?o.revision:1;if(!Number.isSafeInteger(o.sourceVersion))o.sourceVersion=0});
  s.requirements.forEach(r=>{r.status=['draft','confirmed'].includes(r.status)?r.status:'draft';r.revision=Number.isSafeInteger(r.revision)?r.revision:1;if(!Number.isSafeInteger(r.sourceVersion))r.sourceVersion=0});
  s.qa.forEach(t=>{if(!Number.isSafeInteger(t.sourceVersion))t.sourceVersion=0});
  s.history=s.history||[];s.localReviewed=false;return s;
 }
 function changeSource(s,next){
  if(next===s.source)return false;
  s.source=next;s.sourceVersion++;s.localReviewed=false;return true;
 }
 function saveReview(s,o){
  const old=s.obligations.find(x=>x.id===o.id);
  if(!['pending','accepted','revise','rejected'].includes(o.review))throw Error('Unknown review state.');
  if(o.review==='rejected'&&!o.note.trim())throw Error('Rejected candidates require a review rationale.');
  g.ProductRisk.validateObligation(o,s.obligations,s.source);
  o.sourceVersion=s.sourceVersion;o.revision=(old?.revision||0)+1;
  if(old)s.obligations=s.obligations.map(x=>x.id===o.id?o:x);else s.obligations.push(o);
  s.localReviewed=false;
  return o;
 }
 function criteriaFor(o){
  const q=o.quote.toLowerCase();
  const lines=[];
  if(q.includes('customer tax identification number')&&q.includes('invoice date')&&q.includes('tax code')&&q.includes('invoice total')){
   lines.push('Given an applicable sales invoice, when pre-export validation runs, then check customer tax ID, invoice date, tax code, invoice total and customer account reference where applicable.');
   lines.push('Given a missing required field, when validation runs, then identify the field and the record; confirm severity and blocking policy separately.');
  }else if(q.includes('originating accounting journal transaction')&&q.includes('accounting')){
   lines.push('Given configured accounting or integrated accounting with billing, when an invoice is exported, then preserve its originating journal identifier, transaction date and archival/document number.');
   lines.push('Given billing-only configuration, verify that the accounting-specific requirement is not incorrectly imposed.');
  }else if(q.includes('critical validation failures')&&q.includes('authorised')){
   lines.push('Given a critical validation failure, when final export is requested, then block export until corrected or reviewed by an authorised compliance reviewer.');
   lines.push('Given a user without authorisation, when they attempt to bypass a critical failure, then deny the override.');
  }else{
   lines.push(...draftTests(o.quote));
  }
  return lines;
 }
 function proposeRequirement(s,o,id){
  if(!current(s,o))throw Error('Accept and ground the obligation first.');
  if(s.requirements.some(r=>r.link===o.id))return null;
  const criteria=criteriaFor(o);
  const r={id,text:'Implement and verify: '+o.text,note:criteria.join('\n'),link:o.id,status:'draft',revision:1,sourceVersion:s.sourceVersion,obligationRevision:o.revision,generated:true};
  s.requirements.push(r);s.localReviewed=false;return r;
 }
 function saveRequirement(s,r){
  const o=s.obligations.find(x=>x.id===r.link);if(!o||!current(s,o))throw Error('Select a currently accepted, source-grounded obligation.');
  if(!['draft','confirmed'].includes(r.status))throw Error('Unknown requirement status.');
  if(!r.note.trim())throw Error('Acceptance criteria are required.');
  const old=s.requirements.find(x=>x.id===r.id);r.revision=(old?.revision||0)+1;r.sourceVersion=s.sourceVersion;r.obligationRevision=o.revision;
  if(old)s.requirements=s.requirements.map(x=>x.id===r.id?r:x);else s.requirements.push(r);
  s.localReviewed=false;return r;
 }
 function saveTest(s,t){
  const r=s.requirements.find(x=>x.id===t.link);if(!r||!reqCurrent(s,r))throw Error('Confirm the linked requirement before mapping QA.');
  if(!['planned','passed','failed','blocked'].includes(t.review))throw Error('Unknown test state.');
  if(!t.note.trim())throw Error('Add the expected outcome or negative scenario.');
  if(t.review==='passed'&&!t.evidence?.trim())throw Error('A passed test needs evidence or a result reference.');
  t.sourceVersion=s.sourceVersion;t.requirementRevision=r.revision;
  if(s.qa.some(x=>x.id===t.id))s.qa=s.qa.map(x=>x.id===t.id?t:x);else s.qa.push(t);
  s.localReviewed=false;return t;
 }
 function coverage(s){
  const accepted=s.obligations.filter(o=>current(s,o)),req=s.requirements.filter(r=>reqCurrent(s,r)),tests=s.qa.filter(t=>testCurrent(s,t));
  return {accepted,req,tests,mapped:req.filter(r=>tests.some(t=>t.link===r.id)),stale:s.obligations.filter(o=>o.review==='accepted'&&!current(s,o)).length};
 }
 function gates(s,risks){
  const c=coverage(s);return [
   ['Source text and at least one accepted obligation',!!s.source.trim()&&c.accepted.length>0],
   ['All candidates resolved against current source',s.obligations.length>0&&s.obligations.every(o=>o.sourceVersion===s.sourceVersion&&(current(s,o)||o.review==='rejected'&&!!o.note.trim()))],
   ['Every accepted obligation has a confirmed requirement',c.accepted.length>0&&c.accepted.every(o=>c.req.some(r=>r.link===o.id))],
   ['Every confirmed requirement has a current QA mapping',c.req.length>0&&c.mapped.length===c.req.length],
   ['No current failed or blocked tests',!c.tests.some(t=>['failed','blocked'].includes(t.review))],
   ['Non-empty release draft, no configured claim risks',!!s.release.trim()&&risks.length===0]
  ];
 }
 function trace(s){return s.obligations.map(o=>({obligation:o,grounded:current(s,o),requirements:s.requirements.filter(r=>r.link===o.id).map(r=>({requirement:r,confirmed:reqCurrent(s,r),tests:s.qa.filter(t=>t.link===r.id).map(t=>({test:t,current:testCurrent(s,t)}))}))}))}
 g.ProductPipeline=Object.freeze({extract,classify,sentences,draftTests,migrate,changeSource,current,reqCurrent,testCurrent,saveReview,proposeRequirement,saveRequirement,saveTest,coverage,gates,trace});
})(typeof window==='undefined'?globalThis:window);
