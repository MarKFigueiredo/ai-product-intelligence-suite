'use strict';
// A conservative wording detector: remove only narrowly scoped negated guarantees,
// never suppress a different positive claim in the same sentence.
(function(g){
 function absoluteClaim(text){
  const cleaned=String(text??'').normalize('NFKC').replace(/\b(?:does\s+not|do\s+not|did\s+not|doesn't|don't|didn't|cannot|can\s+not|can't|will\s+not|won't|never)\s+(?:guarantee|ensure)\b/gi,'').replace(/\b(?:não|nao)\s+(?:garante|garantimos|assegura|asseguramos)\b/gi,'');
  return /\b(?:guarantees?|guaranteed|100\s*%\s*compliant|fully\s+compliant|ensures?\s+(?:100\s*%\s*)?(?:legal\s+)?compliance|100\s*%\s*compliance|garante(?:m)?\s+(?:a\s+)?(?:conformidade\s+legal|conformidade\s+total)|assegura\s+(?:a\s+)?conformidade\s+legal)\b/i.test(cleaned);
 }
 function normalizedObligation(text){return String(text??'').normalize('NFKC').trim().replace(/\s+/gu,' ').toLocaleLowerCase('en');}
 function validateObligation(record,existing,source){
  if(existing.some(o=>o.id!==record.id&&normalizedObligation(o.text)===normalizedObligation(record.text)))throw Error('Duplicate obligation: edit the existing record instead.');
  if(record.review==='accepted'){
   if(!record.note.trim())throw Error('Accepted obligations require a review rationale.');
   if(!record.quote.trim()||!source.includes(record.quote))throw Error('Accepted obligations need an exact passage in the source.');
  }
 }
 g.ProductRisk=Object.freeze({absoluteClaim,normalizedObligation,validateObligation});
})(typeof window==='undefined'?globalThis:window);
