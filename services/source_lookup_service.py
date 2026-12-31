"""Source lookup helpers used by compliance workflow rendering."""

from __future__ import annotations

from typing import Any


def _chunk_id(chunk: Any) -> str:
    """Read the id from a SourceChunk object or from a plain dictionary."""

    if isinstance(chunk, dict):
        value = chunk.get("source_id") or chunk.get("id")
    else:
        value = getattr(chunk, "id", None)
    return str(value or "").strip()


def source_by_id(source_chunks: list[Any] | None, source_id: str | None) -> Any:
    """Return the first source chunk matching a source id.

    Accepts SourceChunk objects (used by the Interpret screen) and dictionaries.

    Returns an empty dictionary when no source is found. This keeps UI code
    simple and avoids direct dependency on local helper functions.
    """

    if not source_chunks or not source_id:
        return {}

    for chunk in source_chunks:
        if _chunk_id(chunk) == str(source_id).strip():
            return chunk

    return {}
