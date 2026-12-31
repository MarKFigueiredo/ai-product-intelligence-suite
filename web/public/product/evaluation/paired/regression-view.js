"use strict";
document.getElementById("regression-file").onchange=async e=>{
 const out=document.getElementById("regression-report"),f=e.target.files[0];if(!f)return;
 try{if(f.size>500000)throw Error();const r=JSON.parse(await f.text());if(r.schema!==1||r.suite!=="synthetic-obligation-100-v1"||r.routing_authorized!==false||!Array.isArray(r.models)||r.models.length>3)throw Error();
  const lines=[];for(const m of r.models){if(typeof m.model!=="string"||m.model.length>200||!Number.isInteger(m.paired_cases)||m.paired_cases<0||m.paired_cases>100||!["investigate","structural_checks_clear"].includes(m.status)||!Array.isArray(m.flags)||m.flags.length>10||m.flags.some(x=>typeof x!=="string"||x.length>100))throw Error();const p=document.createElement("p");p.textContent=m.model+" · "+m.paired_cases+" matched cases · "+m.status.replaceAll("_"," ")+(m.flags.length?" · "+m.flags.join(", "):"");lines.push(p)}
  out.replaceChildren(...lines);if(!lines.length)out.textContent="No captures in report.";
 }catch{out.textContent="Invalid regression report."}
};
