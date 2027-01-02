"""Copy the ERP MCP source into the two sites and the server.

python web/erp_mcp_sync.py           copy the files
python web/erp_mcp_sync.py --check   fail if a copy is different

Edit only erp-mcp/. Then run this script and python web/release_files.py.
"""
import argparse
from pathlib import Path

WEB = Path(__file__).resolve().parent
SOURCE = WEB.parent / "erp-mcp"
PAGE = {"web/index.html": "index.html", "web/mcp.css": "mcp.css", "web/tasks.json": "tasks.json",
        "web/app.mjs": "app.js", "src/core.mjs": "core.js", "src/benchmark.mjs": "benchmark.js",
        "web/connectors.html": "connectors.html", "web/connectors.json": "connectors.json", "web/connectors-ui.mjs": "connectors-ui.js",
        "web/evidence.html": "evidence.html", "web/evidence-ui.mjs": "evidence-ui.js", "src/evidence.mjs": "evidence.js",
        "web/controls.html": "controls.html", "web/controls-ui.mjs": "controls-ui.js", "src/controls.mjs": "controls.js"}
SERVER = {"src/core.mjs": "core.mjs", "src/adapter.mjs": "adapter.mjs", "src/agent.mjs": "agent.mjs", "src/hard-tasks.mjs": "hard-tasks.mjs", "src/scope.mjs": "scope.mjs",
          "src/api-route.mjs": "erp-api-route.mjs", "src/hosted.mjs": "erp-hosted.mjs",
          "src/connectors.mjs": "connectors.mjs", "src/connector-api.mjs": "connector-api.mjs",
          "src/evidence.mjs": "evidence.mjs", "src/controls.mjs": "controls.mjs", "src/oauth.mjs": "oauth.mjs"}


def copies():
    for edition in ("public", "private"):
        for source, name in PAGE.items():
            text = (SOURCE / source).read_text(encoding="utf-8")
            # The sites publish the modules with the extension .js.
            yield WEB / edition / "product/mcp" / name, text.replace("'./core.mjs'", "'./core.js'") if name.endswith(".js") else text
    for source, name in SERVER.items():
        yield WEB / "server" / name, (SOURCE / source).read_text(encoding="utf-8")


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--check", action="store_true")
    args = parser.parse_args()
    stale = [(path, text) for path, text in copies() if not path.exists() or path.read_text(encoding="utf-8") != text]
    if args.check and stale:
        parser.error("Different from erp-mcp/: " + ", ".join(str(p.relative_to(WEB)) for p, _ in stale) + ". Run python web/erp_mcp_sync.py")
    for path, text in stale:
        path.write_text(text, encoding="utf-8")
    print("All copies match erp-mcp/" if args.check else f"Updated {len(stale)} files")


if __name__ == "__main__":
    main()
