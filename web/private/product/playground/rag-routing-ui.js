"use strict";
(()=>{const root=document.getElementById("rag-routing-report"),runs=window.RAG_ROUTING_RUNS;if(!root||!runs?.length)return;
const el=(tag,text)=>{const a=document.createElement(tag);if(text!==undefined)a.textContent=text;return a;};
const table=(heads,rows)=>{const t=el("table"),tr=el("tr");heads.forEach(h=>tr.append(el("th",h)));const head=el("thead");head.append(tr);t.append(head);const body=el("tbody");rows.forEach(r=>{const row=el("tr");r.forEach(v=>row.append(el("td",String(v??"—"))));body.append(row)});t.append(body);return t;};
root.append(table(["Routing profile","Captured stages","Exact citations","Stage latency (ms)","Estimated tokens cost"],runs.map(r=>[r.profile,r.stages.filter(s=>s.status==="captured").length,r.stages.flatMap(s=>s.findings||[]).filter(f=>f.exact).length+"/"+r.stages.flatMap(s=>s.findings||[]).length,r.total_stage_latency_ms,r.estimated_total_usd==null?"—":"$"+r.estimated_total_usd.toFixed(5)])));
const run=el("select"),stage=el("select"),rLabel=el("label","Routing profile "),sLabel=el("label","Agent stage "),detail=el("div");
runs.forEach((v,i)=>{const o=el("option",v.profile);o.value=i;run.append(o)});rLabel.append(run);sLabel.append(stage);root.append(rLabel,sLabel,detail);
function render(){const r=runs[+run.value],s=r.stages[+stage.value];detail.replaceChildren();if(!s)return;detail.append(el("h3",s.role+" · "+(s.model||"not called")),el("p",s.route?.reason||s.status));if(s.retrieval){detail.append(el("p",s.retrieval.method),el("p","Query: "+s.retrieval.query),table(["Source","BM25 score","Included"],s.retrieval.ranking.map(x=>[x.id,x.score,x.selected?"Yes":"No"])));}
for(const f of s.findings||[]){const node=el("section");node.className="card";node.append(el("strong",f.decision+" · "+f.source_id+" · "+(f.exact?"Exact source":"Invalid source")),el("p",f.text),el("blockquote",f.quote));if(f.provenance)node.append(el("p","Original document "+f.provenance.document_id+" · character offsets "+f.provenance.start+"–"+f.provenance.end),el("p","SHA-256: "+f.provenance.sha256));detail.append(node)}
detail.append(el("p","Structural checks only. Claim support, missed conditions and interpretation require independent review."));}
function choices(){stage.replaceChildren();runs[+run.value].stages.forEach((s,i)=>{const o=el("option",s.role);o.value=i;stage.append(o)});render();}
run.onchange=choices;stage.onchange=render;choices();
})();
