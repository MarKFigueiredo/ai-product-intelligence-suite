"""Run the rule-engine evaluation and save the results shown in the app."""
from __future__ import annotations

import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from services.rule_engine_evaluation import RESULT_FILE, evaluate_rule_engine  # noqa: E402

if __name__ == "__main__":
    result = evaluate_rule_engine()
    RESULT_FILE.write_text(json.dumps(result, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    print(json.dumps(result, indent=2, ensure_ascii=False))
