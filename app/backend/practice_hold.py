"""Practice-set cards wait until their topic chapter is studied (03-12-26).

Daniel (USER ORDER 03-12-26): the practice-set questions he answered once became review cards, and the ones for
chapters he has not reached yet ate the 100-a-day chapter review limit. A practice block ("Practice 7: Databases",
or one block of the "Flagged community questions" set, whose block title names its topic) belongs to the lesson
chapter with the same topic ("Chapter 8: Databases"). RULE: a practice card counts toward the daily review only when
that lesson chapter has at least one completed block in `progress` ("has a progress row"). Until then the card is
HELD: hidden from the due list and counted in one line ("N practice questions wait until you study their chapter").
Nothing is deleted or rescheduled: the card keeps its interval, ease and due date, and appears the moment a lesson
block of its chapter is completed.

Why "has a progress row" and not "fully done": a lesson block counts only on a perfect score, so one hard block would
keep a whole chapter "not done" for good and hide its practice cards forever; and a chapter he is part-way through
(6 of 7 blocks) is a chapter he has studied.

A book with no "Practice N: <topic>" sections (every other book today) has no practice blocks: nothing is held.
A practice topic that matches no lesson chapter is never held (fail open).
Pure functions plus one cached module read; no database access here (store.review_parked reads `progress`).
"""
from __future__ import annotations

import re
from typing import Any

_LESSON = re.compile(r"^\s*Chapter\s+\d+\s*:\s*(.+?)\s*$", re.I)
_PRACTICE = re.compile(r"^\s*Practice\s+\d+\s*:\s*(.+?)\s*$", re.I)
_FLAGGED = re.compile(r"^\s*Flagged\s*:\s*(.+?)\s*(?:\(\d+\))?\s*$", re.I)
BLOCK_ID = re.compile(r"^ch(\d{2,3})-b(\d{2,3})$")

_CACHE: dict[str, tuple[Any, dict[str, int]]] = {}


def _topic(text: str) -> str:
    return " ".join(text.lower().split())


def block_id(chapter: int, block: int) -> str:
    return f"ch{chapter:02d}-b{block:02d}"


def practice_blocks_of(module: dict[str, Any]) -> dict[str, int]:
    """{practice block id: lesson chapter number (1-based)} for every practice / flagged block whose topic names a
    lesson chapter of the same book. {} when the book has none."""
    sections = ((module or {}).get("tutorialData") or {}).get("sections") or []
    lessons: dict[str, int] = {}
    for number, section in enumerate(sections, 1):
        found = _LESSON.match(str(section.get("title", "")))
        if found:
            lessons.setdefault(_topic(found.group(1)), number)
    out: dict[str, int] = {}
    for number, section in enumerate(sections, 1):
        title = str(section.get("title", ""))
        items = section.get("items") or []
        practice = _PRACTICE.match(title)
        if practice:
            chapter = lessons.get(_topic(practice.group(1)))
            if chapter:
                for block in range(1, len(items) + 1):
                    out[block_id(number, block)] = chapter
        elif re.match(r"^\s*Flagged\b", title, re.I):
            for block, item in enumerate(items, 1):
                term = item.get("term", "") if isinstance(item, dict) else ""
                topic = _FLAGGED.match(str(term))
                chapter = lessons.get(_topic(topic.group(1))) if topic else None
                if chapter:
                    out[block_id(number, block)] = chapter
    return out


def practice_blocks(module_id: str) -> dict[str, int]:
    """practice_blocks_of for a book id, cached per loaded module. {} for an unknown book."""
    import ai   # lazy: ai imports store, store imports this module

    try:
        module = ai.load_module(None, module_id)
    except (ValueError, OSError):
        return {}
    cached = _CACHE.get(module_id)
    if cached and cached[0] is module:
        return cached[1]
    mapping = practice_blocks_of(module)
    _CACHE[module_id] = (module, mapping)
    return mapping


def practice_set_of(module: dict[str, Any]) -> list[str]:
    """Every block of every practice / flagged section, topic matched or not: the cards of these blocks use the
    PRACTICE daily quota, never the chapter one (08-12-26). [] when the book has none."""
    sections = ((module or {}).get("tutorialData") or {}).get("sections") or []
    out: list[str] = []
    for number, section in enumerate(sections, 1):
        title = str(section.get("title", ""))
        if _PRACTICE.match(title) or re.match(r"^\s*Flagged\b", title, re.I):
            out += [block_id(number, block) for block in range(1, len(section.get("items") or []) + 1)]
    return out


def practice_set(module_id: str) -> list[str]:
    """practice_set_of for a book id. [] for an unknown book."""
    import ai   # lazy, as in practice_blocks

    try:
        return practice_set_of(ai.load_module(None, module_id))
    except (ValueError, OSError):
        return []


def studied_chapters(block_ids: Any) -> set[int]:
    """Chapter numbers that have at least one completed block ("ch11-b03" -> 11)."""
    studied: set[int] = set()
    for value in block_ids:
        found = BLOCK_ID.match(str(value))
        if found:
            studied.add(int(found.group(1)))
    return studied


def parked_blocks(mapping: dict[str, int], studied: set[int]) -> list[str]:
    """The practice blocks whose lesson chapter is not studied yet, sorted."""
    return sorted(block for block, chapter in mapping.items() if chapter not in studied)
