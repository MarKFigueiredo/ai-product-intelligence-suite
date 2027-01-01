"""Compare keyword search, embeddings, hybrid search and reranking on the full AI Act.

python scripts/run_law_retrieval_benchmark.py --corpus data/ --modules NODE_DIR

Needs: pip install wordllama "tokenizers<1"; npm install @energetic-ai/core @energetic-ai/embeddings
@energetic-ai/model-embeddings-en in NODE_DIR. Both models run locally and cost nothing.

Add --openai text-embedding-3-small --send-public-law to include an OpenAI model. It uses
OPENAI_API_KEY, sends only the public law and the questions, and is billable (well under $0.05).
"""
import argparse
import hashlib
import json
import os
import random
import re
import shutil
import subprocess
import tempfile
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
QUESTIONS = ROOT / "benchmark/real_law_retrieval/questions.json"
RESULTS = ROOT / "benchmark/results/law_retrieval.json"
SHORTLIST, RRF_K = 20, 60
MODELS = {"wordllama": "WordLlama 256 (static word vectors)", "sentence_encoder": "Universal Sentence Encoder Lite, 2018"}


def passages(corpus):
    """One passage per numbered paragraph, always with the article title."""
    out = []
    for article in json.loads((corpus / "en/articles.json").read_text(encoding="utf-8"))["articles"]:
        for i, part in enumerate(re.split(r"\n(?=\d+\. )", article["body"])):
            out.append({"id": f"{article['article_number']}-{i}", "article": int(article["article_number"]), "text": f"{article['title']}. {part.strip()}"})
    return out


def article_ranking(scores, items):
    """Best passage decides the position of its article. Passages without any score are not ranked."""
    best = {}
    for score, p in zip(scores, items):
        if score > best.get(p["article"], 0):
            best[p["article"]] = score
    return sorted(best, key=lambda a: (-best[a], a))


def fuse(*rankings):
    points = {}
    for ranking in rankings:
        for i, a in enumerate(ranking):
            points[a] = points.get(a, 0) + 1 / (RRF_K + i + 1)
    return sorted(points, key=lambda a: (-points[a], a))


def rerank(first, second):
    order = {a: i for i, a in enumerate(second)}
    return sorted(first[:SHORTLIST], key=lambda a: order.get(a, len(order))) + first[SHORTLIST:]


def openai_scores(model, texts, questions, key):
    """Cosine similarity of every question to every passage."""
    vectors = []
    for start in range(0, len(texts + questions), 100):
        batch = (texts + questions)[start:start + 100]
        request = urllib.request.Request("https://api.openai.com/v1/embeddings", method="POST",
                                         data=json.dumps({"model": model, "input": batch, "encoding_format": "float"}).encode(),
                                         headers={"Authorization": "Bearer " + key, "Content-Type": "application/json"})
        with urllib.request.urlopen(request, timeout=90) as response:
            data = sorted(json.load(response)["data"], key=lambda d: d["index"])
        if len(data) != len(batch):
            raise ValueError("Incomplete embeddings response")
        vectors += [d["embedding"] for d in data]
    norm = [sum(x * x for x in v) ** .5 for v in vectors]
    n = len(texts)
    return [[sum(a * b for a, b in zip(vectors[n + q], vectors[i])) / norm[n + q] / norm[i] for i in range(n)] for q in range(len(questions))]


def rank_of(ranking, wanted):
    return next((i for i, a in enumerate(ranking, 1) if a in wanted), None)


def summary(ranks):
    n = len(ranks)
    return {"n": n, "first": sum(r == 1 for r in ranks), "top5": sum(r is not None and r <= 5 for r in ranks),
            "mrr": round(sum(1 / r for r in ranks if r) / n, 3)}


def gain_interval(base, other, k=5, rounds=10000):
    """Paired bootstrap of the change in top-k hits, in percentage points."""
    diffs = [(o is not None and o <= k) - (b is not None and b <= k) for b, o in zip(base, other)]
    rng = random.Random(17)
    means = sorted(sum(rng.choices(diffs, k=len(diffs))) / len(diffs) for _ in range(rounds))
    return [round(100 * means[int(rounds * .025)], 1), round(100 * means[int(rounds * .975)], 1)]


def summarise(rows):
    methods = list(rows[0]["ranks"])
    out = {}
    for kind in ("plain", "legal"):
        chosen = [r for r in rows if r["kind"] == kind]
        base = [r["ranks"]["bm25"] for r in chosen]
        out[kind] = {m: {**summary([r["ranks"][m] for r in chosen]),
                         **({} if m == "bm25" else {"top5_gain_95": gain_interval(base, [r["ranks"][m] for r in chosen])})} for m in methods}
    return out


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--corpus", type=Path, required=True)
    parser.add_argument("--modules", type=Path, required=True)
    parser.add_argument("--openai", metavar="MODEL")
    parser.add_argument("--send-public-law", action="store_true")
    args = parser.parse_args()
    key = os.getenv("OPENAI_API_KEY")
    if args.openai and not (key and args.send_public_law):
        parser.error("--openai needs OPENAI_API_KEY and --send-public-law")
    import wordllama
    items, data = passages(args.corpus), json.loads(QUESTIONS.read_text(encoding="utf-8"))
    questions = data["questions"]
    with tempfile.TemporaryDirectory() as folder:
        source, target = Path(folder) / "passages.json", Path(folder) / "scores.json"
        source.write_text(json.dumps(items), encoding="utf-8")
        subprocess.run(["node", str(ROOT / "scripts/retrieval_scores.mjs"), str(source), str(QUESTIONS), str(target), str(args.modules)], check=True)
        scores = json.loads(target.read_text(encoding="utf-8"))
    with tempfile.TemporaryDirectory() as folder:
        # The package ships its tokenizer in "tokenizers" but looks in "tokenizer", or in a cache folder.
        cache = Path(folder) / "tokenizers"
        cache.mkdir()
        for file in (Path(wordllama.__file__).parent / "tokenizers").glob("*.json"):
            shutil.copy(file, cache)
        model = wordllama.WordLlama.load(cache_dir=Path(folder), disable_download=True)
    p, q = model.embed([i["text"] for i in items], norm=True), model.embed([x["question"] for x in questions], norm=True)
    scores["wordllama"] = (q @ p.T).tolist()
    models = dict(MODELS)
    if args.openai:
        models["openai"] = args.openai + " (OpenAI)"
        scores["openai"] = openai_scores(args.openai, [i["text"] for i in items], [x["question"] for x in questions], key)
    rows = []
    for i, x in enumerate(questions):
        base = article_ranking(scores["bm25"][i], items)
        rankings = {"bm25": base}
        for name in models:
            own = article_ranking(scores[name][i], items)
            rankings |= {name: own, f"hybrid_{name}": fuse(base, own), f"rerank_{name}": rerank(base, own)}
        rows.append({"id": x["id"], "kind": x["kind"], "ranks": {m: rank_of(r, x["articles"]) for m, r in rankings.items()}, "first": {m: r[0] for m, r in rankings.items()}})
    result = {"schema": 1, "articles": len({i["article"] for i in items}), "passages": len(items), "models": models, "shortlist": SHORTLIST, "rrf_k": RRF_K,
              "questions_sha256": hashlib.sha256(QUESTIONS.read_bytes()).hexdigest(), "summary": summarise(rows), "rows": rows}
    RESULTS.write_text(json.dumps(result, indent=1) + "\n", encoding="utf-8")
    for kind, methods in result["summary"].items():
        for m, s in methods.items():
            print(kind, m, s)


if __name__ == "__main__":
    main()
