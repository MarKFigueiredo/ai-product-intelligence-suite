"""Build the page that compares search methods on the AI Act. Use --check in CI."""
import argparse
import json
from html import escape
from pathlib import Path

WEB = Path(__file__).resolve().parent
RESULTS = WEB.parent / "benchmark/results/law_retrieval.json"
QUESTIONS = WEB.parent / "benchmark/real_law_retrieval/questions.json"
TARGETS = [WEB / edition / "product/evaluation/retrieval/index.html" for edition in ("public", "private")]
REPO = "https://github.com/MarKFigueiredo/ai-product-intelligence-suite/blob/main/"


def label(method, models):
    if method == "bm25":
        return "Keywords only (BM25, used by the site)"
    for prefix, text in (("hybrid_", "Keywords and embeddings combined"), ("rerank_", "Keywords, then reranked by embeddings")):
        if method.startswith(prefix):
            return f"{text} · {models[method.removeprefix(prefix)]}"
    return f"Embeddings only · {models[method]}"


def page():
    data = json.loads(RESULTS.read_text(encoding="utf-8"))
    questions = {q["id"]: q for q in json.loads(QUESTIONS.read_text(encoding="utf-8"))["questions"]}
    plain, legal, models = data["summary"]["plain"], data["summary"]["legal"], data["models"]
    rows = ""
    for m, s in plain.items():
        low, high = s.get("top5_gain_95", (None, None))
        gain = "Baseline" if low is None else f"{low:+g} to {high:+g} points"
        rows += f"<tr><td>{escape(label(m, models))}</td><td>{s['first']} of {s['n']}</td><td>{s['top5']} of {s['n']}</td><td>{gain}</td><td>{legal[m]['top5']} of {legal[m]['n']}</td></tr>"
    better = [m for m, s in plain.items() if s.get("top5_gain_95", [0])[0] > 0]
    best = max((m for m in plain if m != "bm25"), key=lambda m: (plain[m]["top5"], plain[m]["mrr"]))
    verdict = (f"{escape(label(better[0], models))} found more answers than keywords, beyond what chance would explain." if better else
               f"No method was clearly better than keywords. The best one found {plain[best]['top5']} of {plain[best]['n']} answers in the first five, against {plain['bm25']['top5']}, and that difference could be chance.")
    missed = "".join(f"<li>{escape(questions[r['id']]['question'])} <span class=\"muted\">Expected: Article {' or '.join(map(str, questions[r['id']]['articles']))}</span></li>"
                     for r in data["rows"] if all(v is None or v > 5 for v in r["ranks"].values()))
    decision = ("The Live AI Lab now answers questions about the law with this method. A model then ranks the passages, and fixed code removes any point without an exact quotation. The fixed examples keep keyword search, because they have only a few sentences." if better else
                "The site keeps keyword search for now. Adding embeddings would mean more cost and another supplier without a measured gain. The next test is a stronger embeddings model on the same frozen questions.")
    return f"""<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src 'self';style-src 'self';object-src 'none';form-action 'none';base-uri 'none'"><title>AI Product Intelligence | Search on a real law</title><link rel="stylesheet" href="../../../style.css"><link rel="stylesheet" href="retrieval.css"></head><body>
<header><div class="topbar"><a class="brand" href="../../"><span class="mark">PI</span>AI Product Intelligence</a><a href="../" class="subtle">Evaluation Lab</a></div></header>
<main class="container"><div class="hero"><div class="eyebrow">Evaluation · search</div><h1>Search works until people use their own words</h1><p class="muted">With the vocabulary of the law, keyword search found the right article in the first five results for {legal['bm25']['top5']} of {legal['bm25']['n']} questions. With everyday questions, it did so for {plain['bm25']['top5']} of {plain['bm25']['n']}.</p></div>
<section class="card"><h2>Do embeddings solve it?</h2><p>{verdict}</p><div class="scroll"><table><thead><tr><th>Method</th><th>Everyday questions: right article first</th><th>Right article in the first five</th><th>Change in the first five, 95% interval</th><th>Legal wording: in the first five</th></tr></thead><tbody>{rows}</tbody></table></div></section>
<section class="card"><h2>Decision</h2><p>{decision}</p></section>
<section class="card"><h2>How it was measured</h2><p>All {data['articles']} articles of the EU AI Act in English, split into {data['passages']} passages. The {plain['bm25']['n'] + legal['bm25']['n']} questions and their expected articles were written and frozen before any method ran. Hybrid search merges both rankings. Reranking reorders the first {data['shortlist']} articles found by keywords.</p></section>
<section class="card"><h2>Limits</h2><p>An AI assistant wrote the questions and the expected answers, and no lawyer has checked them. Some questions could also be answered by an article that was not listed, so the real results may be somewhat better. {'The embeddings models are small and free; a newer model may do better.' if 'openai' not in models else 'The local embeddings models are small and free.'} Finding the right article does not mean that an answer based on it is correct.</p></section>
<section class="card"><details><summary>Everyday questions that every method missed</summary><ul>{missed}</ul></details></section>
<p class="muted">Legal text: Regulation (EU) 2024/1689, © European Union, EUR-Lex. <a class="link" href="{REPO}benchmark/real_law_retrieval/questions.json">Questions</a> · <a class="link" href="{REPO}benchmark/results/law_retrieval.json">Every result</a> · <a class="link" href="{REPO}scripts/run_law_retrieval_benchmark.py">Script</a></p></main></body></html>
"""


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check", action="store_true")
    args = parser.parse_args()
    html = page()
    for target in TARGETS:
        if args.check:
            if not target.exists() or target.read_text(encoding="utf-8") != html:
                parser.error("Stale page; run python web/law_retrieval_page.py")
        else:
            target.parent.mkdir(parents=True, exist_ok=True)
            target.write_text(html, encoding="utf-8")
            (target.parent / "retrieval.css").write_text("section.card{margin-bottom:20px;padding:26px}.scroll{overflow-x:auto;margin-top:14px}table{width:100%;border-collapse:collapse;min-width:760px}th,td{text-align:start;padding:11px 12px;border-bottom:1px solid var(--line);vertical-align:top}li{margin:8px 0}summary{cursor:pointer;font-weight:650}.link{text-decoration:underline}\n", encoding="utf-8")
    print("Search page verified" if args.check else "Search page generated")


if __name__ == "__main__":
    main()
