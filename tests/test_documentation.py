import re
import subprocess
import sys
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[1]
DOCS = sorted([*ROOT.glob("*.md"), *(ROOT / "docs").rglob("*.md")])


@pytest.mark.parametrize("path", DOCS, ids=lambda p: str(p.relative_to(ROOT)))
def test_links_and_images_exist(path):
    for target in re.findall(r"\]\(([^)#\s]+)(?:#[^)]*)?\)", path.read_text(encoding="utf-8")):
        if not target.startswith(("http", "mailto")):
            assert (path.parent / target).exists(), target


def test_ai_results_document_matches_the_measurements():
    subprocess.run([sys.executable, "scripts/ai_results_doc.py", "--check"], check=True, cwd=ROOT)


def test_readme_results_match_the_measurements():
    from services.ai_results_service import load_ai_results

    readme, results = (ROOT / "README.md").read_text(encoding="utf-8"), load_ai_results()
    search, repeated = results["search"], results["repeated"]
    assert f"{repeated['passed']} of {repeated['runs']} runs passed every check" in readme
    assert f"{search['semantic']} of {search['total']} found the right article; keyword search found {search['keywords']}" in readme


def test_current_documents_do_not_describe_an_old_version():
    for path in DOCS:
        if "archive" not in path.parts and path.name not in {"CHANGELOG.md"} and path != ROOT / "docs/README.md":
            assert "v1.04" not in path.read_text(encoding="utf-8"), path
