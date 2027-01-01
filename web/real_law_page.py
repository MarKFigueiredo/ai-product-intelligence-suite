"""Build the web page that shows the rule engine on real legislation.

Reads benchmark/results/real_law_evaluation.json. Use --check to confirm the pages are current.
"""
import argparse
import json
from html import escape
from pathlib import Path

WEB = Path(__file__).resolve().parent
SOURCE = WEB.parent / "benchmark/results/real_law_evaluation.json"
TARGETS = [WEB / edition / "product/evaluation/legislation/index.html" for edition in ("public", "private")]
NAMES = {"en": "English", "pt": "Portuguese"}


def page():
    data = json.loads(SOURCE.read_text(encoding="utf-8"))
    held_out, volume = data["sets"]["held_out"], data["full_volume"]
    rows = ""
    for lang, name in NAMES.items():
        for label, stage in (("Before", "before"), ("After", "after")):
            r = held_out[stage][lang]
            rows += (f"<tr><td>{name}</td><td>{label}</td><td>{r['found']} of {r['wanted']} ({r['recall']}%)</td><td>{r['precision']}%</td>"
                     f"<td>{r['list_items']['found']} of {r['list_items']['total']}</td><td>{r['false_alarms']['count']} of {r['false_alarms']['total']}</td></tr>")
    errors = ""
    for lang, name in NAMES.items():
        for title, key in (("missed", "missed"), ("wrongly extracted", "wrongly_extracted")):
            items = held_out["after"][lang][key]
            if items:
                errors += f'<h3>{name}: {title} ({len(items)})</h3><ul lang="{lang if key == "missed" or lang == "pt" else "en"}">' + "".join(f"<li>{escape(i)}</li>" for i in items) + "</ul>"
    units = held_out["after"]["en"]["units"]
    return f"""<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src 'self'; style-src 'self' 'unsafe-inline'; object-src 'none'; form-action 'none'; base-uri 'none'"><title>AI Product Intelligence | Real legislation</title><link rel="stylesheet" href="../../../style.css"><style>.scroll{{overflow-x:auto}}table{{width:100%;border-collapse:collapse}}th,td{{text-align:start;padding:11px 12px;border-bottom:1px solid var(--line)}}section{{margin-bottom:20px;padding:26px}}li{{margin:8px 0}}summary{{cursor:pointer;font-weight:650}}</style></head><body>
<header><div class="topbar"><a class="brand" href="../../"><span class="mark">PI</span>AI Product Intelligence</a><a href="../" class="subtle">Evaluation Lab</a></div></header>
<main class="container"><div class="hero"><div class="eyebrow">Evaluation</div><h1>Real legislation the rules had never seen</h1><p class="muted">The rule engine was corrected on five articles of the EU AI Act and then frozen. Four other articles (10, 26, 50 and 73) were labelled before the engine ran on them and were not used for tuning.</p></div>
<section class="card"><h2>Results on the four held-out articles</h2><div class="scroll"><table><thead><tr><th>Language</th><th>Version</th><th>Obligations found</th><th>Precision</th><th>List items kept</th><th>Wrongly extracted</th></tr></thead><tbody>{rows}</tbody></table></div></section>
<section class="card"><h2>What the test found</h2><p>The first version lost almost every list item under a duty and read some exemptions as prohibitions. Synthetic examples had not shown either fault. Portuguese is still weaker, because Portuguese law often states a duty in the plain present tense, with no word such as <i lang="pt">deve</i>.</p><p>On the full Act in both languages, {volume['exact_quotes']:,} of {volume['quotes']:,} extracted quotes exist word for word in the source.</p></section>
<section class="card"><h2>Limits</h2><p>The held-out set has {units} sentences and list items per language, all from one law. The same AI assistant changed the rules and wrote the labels, and no lawyer has checked them. This measures a rule engine, not an AI model. Finding a duty is not the same as interpreting it correctly.</p></section>
<section class="card"><details><summary>Every miss and every wrong extraction</summary>{errors}</details></section>
<p class="muted">Legal text: Regulation (EU) 2024/1689, © European Union, EUR-Lex. <a href="https://github.com/MarKFigueiredo/ai-product-intelligence-suite/blob/main/scripts/run_real_law_evaluation.py" style="text-decoration:underline">Evaluation script</a></p></main></body></html>
"""


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check", action="store_true")
    check = parser.parse_args().check
    for target in TARGETS:
        if check and (not target.exists() or target.read_text(encoding="utf-8") != page()):
            parser.error(f"{target} is out of date; run python web/real_law_page.py")
        if not check:
            target.parent.mkdir(parents=True, exist_ok=True)
            target.write_text(page(), encoding="utf-8")
