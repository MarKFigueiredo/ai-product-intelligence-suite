"""Bounded concurrent OpenAI benchmark on 100 fixed, wholly synthetic cases."""
import argparse
import hashlib
import json
import os
import time
import urllib.error
import urllib.request
from concurrent.futures import ThreadPoolExecutor, as_completed
from pathlib import Path

from evaluate_llm import ENDPOINT, parse_response, request_payload
from run_corpus import schedule
from synthetic_corpus import VERSION, check_candidates

MODELS = ("gpt-5.4-mini-2026-03-17", "gpt-5.4-nano-2026-03-17")
PRICE = {MODELS[0]: (.75, 4.5), MODELS[1]: (.20, 1.25)}
OUTPUT_CAP = 700


class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *args, **kwargs):
        raise ValueError("Redirect blocked")


def one(index, case, model, key):
    record = {"index": index, "case_id": case["id"], "family": case["family"], "model": model}
    benchmark = {"id": VERSION+":"+case["id"], "source": case["source"]}
    digest = hashlib.sha256(json.dumps(benchmark, ensure_ascii=False, sort_keys=True).encode()).hexdigest()
    body = request_payload(model, benchmark)
    body["max_output_tokens"] = OUTPUT_CAP
    body["reasoning"] = {"effort":"none"}
    req = urllib.request.Request(ENDPOINT, data=json.dumps(body).encode(), headers={
        "Authorization": "Bearer "+key, "Content-Type": "application/json"}, method="POST")
    start = time.monotonic()
    try:
        with urllib.request.build_opener(NoRedirect()).open(req, timeout=90) as response:
            raw = response.read(1000001)
        if len(raw) > 1000000:
            raise ValueError("Oversized response")
        run = parse_response(json.loads(raw), model, benchmark, digest, (time.monotonic()-start)*1000)
        usage = run.get("usage", {})
        if not {"input_tokens", "output_tokens"} <= usage.keys():
            raise ValueError("Missing usage")
        inp, out = PRICE[model]
        record.update(status="captured", version=run["version"], latency_ms=run["latency_ms"], usage=usage,
                      estimated_usd=round((usage["input_tokens"]*inp+usage["output_tokens"]*out)/1_000_000,9),
                      **check_candidates(case, run["candidates"]), run=run)
    except urllib.error.HTTPError as e:
        record.update(status="failed", http_status=e.code)
    except (ValueError, KeyError, TypeError, OSError) as e:
        record.update(status="failed", failure_type=type(e).__name__)
    return record


def capture(key, output, workers=6, caller=one):
    if not 1 <= workers <= 6:
        raise ValueError("Workers must be 1–6.")
    jobs = schedule(list(MODELS),100,20261231)
    assert len(jobs)==200
    output.mkdir(parents=True,exist_ok=False)
    report = {"schema":1,"suite":VERSION,"synthetic":True,"seed":20261231,"requested_calls":len(jobs),
              "output_cap":OUTPUT_CAP,"semantic_review":"pending","records":[]}
    with ThreadPoolExecutor(max_workers=workers) as pool:
        futures={pool.submit(caller,i,case,model,key):i for i,(case,model) in enumerate(jobs,1)}
        for future in as_completed(futures):
            r=future.result()
            run=r.pop("run",None)
            if run is not None:
                filename=f"run-{r['index']:03}.json"
                (output/filename).write_text(json.dumps(run,ensure_ascii=False,indent=2)+"\n")
                r["file"]=filename
            report["records"].append(r)
            report["records"].sort(key=lambda row:row["index"])
            temp=output/".manifest.tmp"
            temp.write_text(json.dumps(report,indent=2)+"\n")
            temp.replace(output/"manifest.json")
    return report


def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument("--output-dir",type=Path,required=True)
    p.add_argument("--workers",type=int,default=6)
    p.add_argument("--send-fictional-benchmark",action="store_true")
    a=p.parse_args()
    key=os.getenv("OPENAI_API_KEY")
    if not key or not a.send_fictional_benchmark:
        p.error("Explicit consent and local API key required.")
    d=capture(key,a.output_dir,a.workers)
    print(f"Captured {sum(r['status']=='captured' for r in d['records'])}/200, no retries. Review pending.")


if __name__=="__main__":
    main()
