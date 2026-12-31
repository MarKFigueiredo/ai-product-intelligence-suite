"""Generate or check the allowlisted files consumed by the GitHub→Sites publisher."""
import argparse
import hashlib
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parent
PROJECT = "product"
REPO = "MarKFigueiredo/ai-product-intelligence-suite"

def inventory():
    editions = {}
    for edition in ("public", "private"):
        base = ROOT / edition
        files = {}
        for file in sorted(base.rglob("*")):
            if file.is_symlink():
                raise ValueError(f"Symlink not allowed: {file}")
            if not file.is_file():
                continue
            path = file.relative_to(base).as_posix()
            if not (path.startswith(PROJECT + "/") or
                    (PROJECT == "product" and path == "style.css")):
                raise ValueError(f"Unexpected deployment path: {path}")
            if any(part.startswith(".") for part in Path(path).parts):
                raise ValueError(f"Hidden path not allowed: {path}")
            data = file.read_bytes()
            files[path] = {"sha256": hashlib.sha256(data).hexdigest(),
                           "bytes": len(data)}
        if PROJECT + "/index.html" not in files:
            raise ValueError("Missing edition entry point")
        editions[edition] = files
    return {"schema": 1, "repository": REPO, "project": PROJECT, "editions": editions}

def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check", action="store_true")
    args = parser.parse_args()
    file = ROOT / "release-files.json"
    expected = json.dumps(inventory(), indent=2, ensure_ascii=False) + "\n"
    if args.check:
        if not file.exists() or file.read_text(encoding="utf-8") != expected:
            parser.error("Stale release file inventory; regenerate it and include the change in your PR")
        print("Release inventory verified")
    else:
        file.write_text(expected, encoding="utf-8")
        print("Release inventory generated")

if __name__ == "__main__":
    main()
