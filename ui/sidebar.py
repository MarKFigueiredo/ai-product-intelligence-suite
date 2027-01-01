"""Sidebar rendering."""
from __future__ import annotations

from typing import Any, Dict

import streamlit as st

from config import (
    AVAILABLE_MODELS,
    DEFAULT_EMBEDDING_MODEL,
    DEFAULT_MODEL,
    DETAIL_LEVELS,
    LANGUAGES,
    PAGE_LABELS,
    REVIEW_MODES,
)
from services.enterprise_controls_service import ROLES


def render_sidebar() -> Dict[str, Any]:
    with st.sidebar:
        show_all = st.session_state.get("show_all_pages", False)
        review_mode = "Full artifact map" if show_all else "Focused review path"
        available_workflows = REVIEW_MODES[review_mode]
        workflow_label = st.radio("Pages", list(available_workflows), format_func=lambda name: PAGE_LABELS.get(name, name), label_visibility="collapsed")
        st.toggle("Show supporting pages", key="show_all_pages", help="Lineage, approvals, connectors, usage data and other reference pages.")
        st.divider()
        demo_mode = st.toggle("Demo Mode", value=True, help="On: fixed rules, free and repeatable. Off: calls an OpenAI model with your own key.")
        with st.expander("Settings"):
            user_name = st.text_input("Demo user", value="Marco Figueiredo")
            role = st.selectbox("Role", ROLES, index=ROLES.index("Product Manager"), help="Simulated. It shows who may do each step; it is not a login.")
            language = st.selectbox("Output language", LANGUAGES, index=0)
            detail = st.selectbox("Detail level", DETAIL_LEVELS, index=1)
            model = st.selectbox("Generation model", AVAILABLE_MODELS, index=AVAILABLE_MODELS.index(DEFAULT_MODEL))
            embedding_model = st.text_input("Embedding model", value=DEFAULT_EMBEDDING_MODEL)
            max_output_tokens = st.slider("Max output tokens", 1000, 7000, 3200, 250)
            top_k = st.slider("Passages given to the model", 3, 12, 7, 1, help="Used with an AI model. Demo Mode reads the whole document.")
    return {
        "workflow_label": workflow_label,
        "review_mode": review_mode,
        "workflow": available_workflows[workflow_label],
        "demo_user": user_name,
        "role": role,
        "demo_mode": demo_mode,
        "model": model,
        "embedding_model": embedding_model,
        "language": language,
        "detail": detail,
        "max_output_tokens": max_output_tokens,
        "top_k": top_k,
    }
