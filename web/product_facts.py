"""One source for the version and for the results shown on the home page.

python web/product_facts.py           write the files
python web/product_facts.py --check   fail if a page, badge or document is out of date
"""
import argparse
import json
import re
from pathlib import Path

WEB = Path(__file__).resolve().parent
ROOT = WEB.parent
EDITIONS = ("public", "private")


def facts():
    search = json.loads((ROOT / "benchmark/results/law_retrieval.json").read_text(encoding="utf-8"))["summary"]["plain"]
    runs = json.loads((WEB / "server/repeat-product.json").read_text(encoding="utf-8"))
    law = json.loads((ROOT / "benchmark/results/real_law_evaluation.json").read_text(encoding="utf-8"))["sets"]["held_out"]["after"]
    return {"version": (ROOT / "VERSION").read_text(encoding="utf-8").strip(),
            "search": {"keywords": search["bm25"]["top5"], "semantic": search["openai"]["top5"], "total": search["bm25"]["n"]},
            "live": {"passed": runs["all_checks_passed"], "runs": runs["runs"]},
            "law": {lang: law[lang]["recall"] for lang in ("en", "pt")}}


def replacements(version):
    """Every other place that shows the version, with the pattern around it."""
    places = {ROOT / "README.md": [(r"(version-)[\d.]+(-blue)", rf"\g<1>{version}\g<2>")]}
    for edition in EDITIONS:
        places[WEB / edition / "product/index.html"] = [(r'(<small class="subtle">)[\d.]+(</small>)', rf"\g<1>{version}\g<2>")]
    places[ROOT / "portfolio/public/index.html"] = [(r'(id="suite-version">v)[\d.]+', rf"\g<1>{version}")]
    places[ROOT / "portfolio/private/index.html"] = [(r"(Core product · v)[\d.]+", rf"\g<1>{version}")]
    return places


def outputs():
    data = facts()
    files = {WEB / edition / "product/facts.js": "window.PRODUCT_FACTS=" + json.dumps(data, separators=(",", ":")) + ";\n" for edition in EDITIONS}
    for path, rules in replacements(data["version"]).items():
        text = path.read_text(encoding="utf-8")
        for pattern, new in rules:
            text, found = re.subn(pattern, new, text)
            if not found:
                raise SystemExit(f"No version found in {path.relative_to(ROOT)}")
        files[path] = text
    return files


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--check", action="store_true")
    args = parser.parse_args()
    stale = [p for p, text in outputs().items() if not p.exists() or p.read_text(encoding="utf-8") != text]
    if args.check and stale:
        parser.error("Out of date: " + ", ".join(str(p.relative_to(ROOT)) for p in stale) + ". Run python web/product_facts.py")
    if not args.check:
        for path, text in outputs().items():
            path.write_text(text, encoding="utf-8")
    print("Version and results are the same everywhere" if args.check else f"Updated {len(stale)} files")


if __name__ == "__main__":
    main()
