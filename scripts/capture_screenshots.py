"""Take the README screenshots from the running product. Needs: pip install playwright && playwright install chromium

python scripts/capture_screenshots.py
"""
import subprocess
import sys
import time
from pathlib import Path

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent.parent
FOLDER = ROOT / "assets/screenshots"
SITE, APP = "http://localhost:8701/product/", "http://localhost:8702"


def main():
    servers = [subprocess.Popen([sys.executable, "-m", "http.server", "8701", "-d", "web/public"], cwd=ROOT, stderr=subprocess.DEVNULL),
               subprocess.Popen([sys.executable, "-m", "streamlit", "run", "app.py", "--server.headless", "true", "--server.port", "8702",
                                 "--browser.gatherUsageStats", "false"], cwd=ROOT, stdout=subprocess.DEVNULL)]
    try:
        time.sleep(6)
        with sync_playwright() as p:
            page = p.chromium.launch().new_page(viewport={"width": 1280, "height": 860})
            page.goto(SITE)
            page.screenshot(path=FOLDER / "01_home.png")
            page.click("text=1 · Interpret the rules")
            page.screenshot(path=FOLDER / "02_interpret.png")
            page.click("text=Home")
            page.click("text=Turn this into a project")
            page.wait_for_url("**/work/")
            page.screenshot(path=FOLDER / "03_own_project.png")
            page.goto(SITE + "live-runs/")
            page.locator("section", has_text="The four runs against the known answer").first.scroll_into_view_if_needed()
            page.evaluate("document.querySelectorAll('section')[1].scrollIntoView()")
            page.screenshot(path=FOLDER / "04_real_runs.png")
            page.goto(APP)
            page.wait_for_selector("text=From a regulation to tested requirements", timeout=60000)
            page.wait_for_timeout(3000)
            page.screenshot(path=FOLDER / "05_python_app.png")
    finally:
        for server in servers:
            server.terminate()


if __name__ == "__main__":
    main()
