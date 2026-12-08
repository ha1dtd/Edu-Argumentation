#!/usr/bin/env python3
"""gate-practice-hold-backend.py - practice cards wait until their chapter is studied (03-12-26).

Daniel (USER ORDER 03-12-26): practice-set review cards for chapters he has not reached ate the 100-a-day limit.
No service, no database: imports app/backend/{practice_hold,store}.py and reads the real CLF book (module.json).
  M  every practice block and every flagged block maps to the lesson chapter of its topic (123 blocks);
  R  the rule: a topic chapter counts as studied with ONE completed lesson block ("has a progress row"); progress
     rows of the practice chapters themselves do not count; nothing is held in a book without practice sets;
     an unmatched topic is never held (fail open);
  Q  the SQL: the hold is inlined from validated block ids only, empty = no filter, the window still takes exactly
     two parameters, the held window and the due window share the same filter;
  W  wiring: the due list, the chapter rows (held/inside/upcoming), the run and the stats all read the hold; nothing
     here writes to review_cards (no schema change, no delete, no reschedule).
Run: python3 gates/gate-practice-hold-backend.py      (exit 1 on any FAIL)
"""
import ast, json, re, sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
BACKEND = ROOT / "app" / "backend"
sys.path.insert(0, str(BACKEND))
import practice_hold as P  # noqa: E402
import store  # noqa: E402

results = []


def check(cid, ok, detail=""):
    results.append(bool(ok))
    print(f"{'PASS' if ok else 'FAIL'}  {cid}  {detail}")


MODULE = json.loads((ROOT / "books" / "t-clf-c02-cloud-practitioner" / "module.json").read_text(encoding="utf-8"))
SECTIONS = MODULE["tutorialData"]["sections"]
MAP = P.practice_blocks_of(MODULE)

# --- M
check("M1 123 practice blocks mapped (106 practice + 17 flagged)", len(MAP) == 123, str(len(MAP)))
check("M2 Practice 1 (Global infrastructure) blocks -> Chapter 2; Practice 7 (Databases) -> Chapter 8",
      MAP["ch21-b01"] == 2 and MAP["ch21-b07"] == 2 and MAP["ch27-b01"] == 8 and MAP["ch27-b06"] == 8)
check("M3 Practice 11 (Security, governance and compliance) -> Chapter 12; Practice 19 -> Chapter 20", MAP["ch31-b01"] == 12 and MAP["ch39-b06"] == 20)
flag = SECTIONS[39]
check("M4 flagged set: each block maps by the topic in its title (\"Flagged: Global infrastructure (1)\" -> 2)",
      flag["title"].startswith("Flagged") and MAP["ch40-b01"] == 2 and all(MAP.get(f"ch40-b{i:02d}") for i in range(1, len(flag["items"]) + 1)))
titles = {i: s["title"] for i, s in enumerate(SECTIONS, 1)}
ok = True
for block, chapter in MAP.items():
    n = int(block[2:4])
    topic = titles[n].split(":", 1)[1].strip() if titles[n].startswith("Practice") else None
    if topic:
        ok &= titles[chapter].split(":", 1)[1].strip().lower() == topic.lower() and titles[chapter].startswith("Chapter")
check("M5 every mapped chapter is a lesson chapter with the same topic text", ok)
check("M6 lesson chapters themselves are never in the map", all(int(b[2:4]) >= 21 for b in MAP))

# --- R
parked = P.parked_blocks(MAP, set())
check("R1 nothing studied -> every practice block is held", len(parked) == 123)
check("R2 ONE completed lesson block of Chapter 2 releases all Practice 1 blocks and its flagged blocks",
      not any(b in P.parked_blocks(MAP, P.studied_chapters(["ch02-b01"])) for b in ("ch21-b01", "ch21-b07", "ch40-b01")))
only_c2 = P.parked_blocks(MAP, P.studied_chapters(["ch02-b01"]))
check("R3 ...and only those: Practice 2 (Chapter 3) is still held", "ch22-b01" in only_c2 and "ch21-b01" not in only_c2)
check("R4 a progress row on a PRACTICE chapter (ch21) does not count as studying Chapter 2",
      "ch21-b01" in P.parked_blocks(MAP, P.studied_chapters(["ch21-b03", "ch25-b01"])))
check("R5 malformed progress ids are ignored", P.studied_chapters(["x", "ch2-b1", "ch02-b01", None, 7]) == {2})
check("R6 book without practice sets -> empty map", P.practice_blocks_of({"tutorialData": {"sections": [{"title": "Chapter 1: A", "items": [{}]}]}}) == {})
odd = {"tutorialData": {"sections": [{"title": "Chapter 1: Alpha", "items": [{}]}, {"title": "Practice 1: Unknown topic", "items": [{}, {}]}, {"title": "Practice 2: alpha", "items": [{}]}]}}
check("R7 a topic that matches no chapter is not held; topic match ignores case", P.practice_blocks_of(odd) == {"ch03-b01": 1})
check("R8 the CLF rule on Daniel's shape: Chapters 1-11 studied -> Practice 11/14/16/17/19 held, Practice 1/3/5/6/7/9/10 free",
      all(f"ch{n}-b01" in P.parked_blocks(MAP, set(range(1, 12))) for n in (31, 34, 36, 37, 39))
      and not any(f"ch{n}-b01" in P.parked_blocks(MAP, set(range(1, 12))) for n in (21, 23, 25, 26, 27, 29, 30)))

# --- Q
check("Q1 no blocks -> FALSE (no filter)", store._parked_in([]) == "FALSE" and store._parked_in(None) == "FALSE")
cond = store._parked_in(["ch31-b01", "ch32-b02"])
check("Q2 blocks are inlined as quoted ids", "IN ('ch31-b01', 'ch32-b02')" in cond and "regexp_replace(question_key" in cond, cond)
evil = store._parked_in(["ch31-b01", "x'); DROP TABLE review_cards;--", "ch3-b1"])
check("Q3 only validated ch<NN>-b<NN> ids reach the SQL", "DROP" not in evil and "'ch31-b01'" in evil and "ch3-b1" not in evil, evil)
budget = {"chapter": 100, "practice": 100, "ai": 30}
w0, w1, w2 = store.review_window_sql(budget), store.review_window_sql(budget, parked=["ch31-b01"]), store.review_window_sql(budget, held=True, parked=["ch31-b01"])
check("Q4 window still takes exactly two parameters (account, module)", all(w.count("%s") == 2 for w in (w0, w1, w2)), f"{w1.count('%s')}")
check("Q5 the due window and the held window carry the same filter; no parked list = no extra filter",
      "NOT regexp_replace" in w1 and "NOT regexp_replace" in w2 and "NOT FALSE" in w0 and "ch31-b01" in w1 and "ch31-b01" in w2)
check("Q6 the quotas are untouched by the hold (100 / 100 / 30 in the window)", "WHEN 'ai' THEN 30 WHEN 'practice' THEN 100 ELSE 100 END" in w1 and store.REVIEW_PER_DAY == 100 and store.REVIEW_PRACTICE_PER_DAY == 100 and store.REVIEW_AI_PER_DAY == 30 and store.REVIEW_YOUNG_SHARE == 0.6)
# --- S (08-12-26): which cards use the PRACTICE quota
SET = P.practice_set_of(MODULE)
check("S1 the practice quota = every practice + flagged block of the CLF book (123), never a lesson block", len(SET) == 123 and set(SET) == set(MAP) and all(int(b[2:4]) >= 21 for b in SET))
check("S2 an unmatched practice topic is still a practice-quota block (it is only never held)", P.practice_set_of(odd) == ["ch02-b01", "ch02-b02", "ch03-b01"])
check("S3 a book without practice sets has none", P.practice_set_of({"tutorialData": {"sections": [{"title": "Chapter 1: A", "items": [{}]}]}}) == [])

# --- W
tree = ast.parse((BACKEND / "store.py").read_text(encoding="utf-8"))
funcs = {n.name: ast.get_source_segment((BACKEND / "store.py").read_text(encoding="utf-8"), n) for n in tree.body if isinstance(n, ast.FunctionDef)}
for name in ("review_due_by_block", "review_due_in_blocks", "review_due_page", "review_stats"):
    check(f"W1 {name} reads the hold", "review_parked(" in funcs[name], "")
check("W2 the chapter rows also hide held practice blocks from 'upcoming' and report practiceHeld",
      "NOT {_parked_in(parked)}" in funcs["review_due_by_block"] and '"practiceHeld"' in funcs["review_due_by_block"])
hold_src = funcs["review_parked"] + (BACKEND / "practice_hold.py").read_text(encoding="utf-8")
check("W3 the hold only reads: no INSERT/UPDATE/DELETE/ALTER anywhere in review_parked or practice_hold",
      not re.search(r"\b(INSERT|UPDATE|DELETE|ALTER|DROP|TRUNCATE)\b", hold_src.replace("Nothing is deleted", "")), "")
check("W4 review_parked reads progress per account + book", "FROM progress WHERE account_id = %s AND module_id = %s" in funcs["review_parked"])
sys.exit(0 if all(results) else 1)
