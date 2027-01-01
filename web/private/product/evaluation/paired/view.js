"use strict";
const out=document.getElementById("report"),e=(tag,text)=>{const a=document.createElement(tag);a.textContent=text;return a};
const fields={unsupported_accepts:"Unsupported or over-scope accepts / case",unsafe_accepts:"Unsafe accepts (semantic or citation failure) / case",invalid_citations:"Invalid citations / case",missed_reference_items:"Missed reference items / case",review_seconds:"Review seconds / case",candidate_count:"Candidates / case"};
document.getElementById("file").onchange=async ev=>{
 const f=ev.target.files[0];if(!f)return;
 try{
  if(f.size>500000)throw Error();
  const r=JSON.parse(await f.text());
  if(r.schema!==1||r.suite!=="synthetic-obligation-100-v1"||r.routing_eligible!==false||!Array.isArray(r.pairs)||r.pairs.length>30)throw Error();
  const nodes=[e("p","Imported report · reviewer identity and provider provenance not verified.")];
  for(const p of r.pairs){
   if(!p.a||!p.b||[p.a.model,p.a.version,p.b.model,p.b.version].some(x=>typeof x!=="string"||!x.trim()||x.length>200)||[p.paired_cases,p.unpaired_a,p.unpaired_b].some(x=>!Number.isInteger(x)||x<0||x>100))throw Error();
   nodes.push(e("h3",p.a.model+" ("+p.a.version+") vs "+p.b.model+" ("+p.b.version+")"),e("p",p.paired_cases+" matched · "+p.unpaired_a+" excluded A · "+p.unpaired_b+" excluded B"));
   if(!p.paired_cases){if(p.metrics!==null)throw Error();nodes.push(e("p","No matched data."));continue}
   const table=e("table",""),head=e("tr","");["Metric","Mean B − A","Descriptive 95% interval"].forEach(t=>head.append(e("th",t)));table.append(head);
   for(const [key,label] of Object.entries(fields)){
    const m=p.metrics?.[key];if(!m&&["unsafe_accepts","invalid_citations"].includes(key)){const row=e("tr","");[label,"Not available in older report","Re-score from capture"].forEach(t=>row.append(e("td",t)));table.append(row);continue}if(!m||!Number.isFinite(m.mean_delta)||!Array.isArray(m.percentile_95)||m.percentile_95.length!==2||!m.percentile_95.every(Number.isFinite)||m.percentile_95[0]>m.percentile_95[1])throw Error();
    const row=e("tr","");[label,m.mean_delta.toFixed(2),m.percentile_95.map(v=>v.toFixed(2)).join(" to ")].forEach(t=>row.append(e("td",t)));table.append(row)
   }nodes.push(table)
  }if(!r.pairs.length)nodes.push(e("p","No model pairs in this report."));out.replaceChildren(...nodes)
 }catch{out.replaceChildren(e("p","Invalid paired-report format. No data transmitted."))}
};
