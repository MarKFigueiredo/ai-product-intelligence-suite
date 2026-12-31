from pathlib import Path

from streamlit.testing.v1 import AppTest

APP = str(Path(__file__).resolve().parents[1] / "app.py")
INTERPRET = "Interpret — Compliance-to-Product Studio"


def _open_interpret() -> AppTest:
    app = AppTest.from_file(APP, default_timeout=60).run()
    workflow = next(r for r in app.radio if r.label == "Workflow")
    return workflow.set_value(INTERPRET).run()


def test_interpret_screen_renders_without_exception():
    app = _open_interpret()
    assert not app.exception
    labels = [s.label for s in app.selectbox]
    assert "Highlight claim terms" in labels
    assert "Select a claim to inspect" in labels
