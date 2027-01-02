// Rules that run before and after the model. They never use the expected answer of a test.
const TERMS={
 total:/\btotal\b/i,
 currency:/\b(currency|moeda|divisa)\b/i,
 tax_code:/\b(tax code|vat code|c[oó]digo (?:de |do )?(?:iva|imposto)|PT-(?:IVA\d+|EXEMPT))\b/i,
 customer_tax_id:/\b(tax (?:number|id)|nif|vat number|n[uú]mero (?:de contribuinte|fiscal))/i,
 description:/\b(description|descri[cç][aã]o)/i
};
const IDS=/\b[A-Z][A-Z0-9]*(?:[-/][A-Z0-9]+)*[-/][A-Z0-9]*\d[A-Z0-9]*\b/g;
const key=n=>String(Math.round(n*1e6)/1e6);
/** Every reading of a written number: 1,530.50 and 1.530,50 and 1.530 are all possible in this data. */
function readings(text){
 const last=Math.max(text.lastIndexOf(','),text.lastIndexOf('.')),out=new Set();
 if(last<0)return [key(Number(text))];
 const whole=text.slice(0,last).replace(/[.,]/g,''),tail=text.slice(last+1);
 out.add(key(Number(whole+'.'+tail)));
 if(tail.length===3)out.add(key(Number(whole+tail)));
 return [...out];
}
const numbers=text=>(text.replace(IDS,' ').match(/\d+(?:[.,]\d+)*/g)||[]);
const numberSet=text=>new Set(numbers(text).flatMap(readings));
/** Is each change asked for in the request, or supported by the invoice's own amounts? */
export function checkScope({request,invoice,changes,suggested={}}){
 const outside=[],unchanged=[];
 for(const [field,value] of Object.entries(changes)){
  if(invoice[field]===value){unchanged.push(field);continue;}
  const written=typeof value==='number'?numberSet(request).has(key(value)):request.toLowerCase().includes(String(value).toLowerCase());
  const asked=Boolean(TERMS[field]?.test(request))&&written;
  if(!asked&&suggested[field]!==value)outside.push(field);
 }
 return {allowed:outside.length===0,outside,unchanged};
}
/** Numbers and identifiers in a text that do not exist in the request or in the tool results. */
export function unsupportedValues(text,sources){
 const joined=sources.map(s=>typeof s==='string'?s:JSON.stringify(s)).join(' \n '),known=numberSet(joined),ids=new Set(joined.toUpperCase().match(IDS)||[]);
 // A count such as "two records" is supported when a list in the results has that length.
 const lists=value=>{if(Array.isArray(value))known.add(key(value.length));if(value&&typeof value==='object')Object.values(value).forEach(lists);};
 sources.filter(s=>typeof s!=='string').forEach(lists);
 const badIds=(text.match(IDS)||[]).filter(id=>!ids.has(id)&&!joined.toUpperCase().includes(id));
 const badNumbers=numbers(text).filter(n=>!readings(n).some(r=>known.has(r)));
 return [...new Set([...badIds,...badNumbers])];
}
