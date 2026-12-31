"""Shared checks shown before a workflow generates output."""
from __future__ import annotations

from typing import Any, Dict

import streamlit as st

from services.enterprise_controls_service import can


def can_generate(settings: Dict[str, Any]) -> bool:
    """Apply the role matrix to generation, not only display it."""
    role = settings.get("role", "Product Manager")
    if can(role, "generate_output"):
        return True
    st.warning(f"The {role} role can review but not generate. Choose Product Manager or Admin in the sidebar to generate.")
    return False


def inputs_complete(fields: Dict[str, str]) -> bool:
    missing = [label for label, value in fields.items() if not str(value or "").strip()]
    if missing:
        st.error("Fill in before generating: " + ", ".join(missing) + ".")
    return not missing


def explain_output_source(settings: Dict[str, Any], data: Dict[str, Any]) -> None:
    """Say how this output was produced, so a demo is never mistaken for a model."""
    if not settings.get("demo_mode", True):
        return
    generation = data.get("_generation") if isinstance(data.get("_generation"), dict) else {}
    if generation.get("mode") == "rule_based":
        st.info("Built from your input with fixed rules. No AI model was called. Every obligation or event comes from your text.")
    else:
        st.info("Prepared sample for the default inputs. Change the text to have your own input processed by the rule engine.")
    if settings.get("language", "English") != "English":
        st.warning(f"Demo Mode does not translate. Output in {settings['language']} needs Demo Mode off and an API key.")
