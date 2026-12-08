#!/usr/bin/env python3
"""gate-srs-backend.py — spaced repetition, server half (21-10-26).

No service, no database: imports app/backend/store.py (pure scheduling + validators) and reads the
migration and main.py as text/AST.
  S  srs_next: the schedule after every grade, floors, caps, lapse rules;
  F  review_first_seen: right -> next study day, wrong -> ten minutes with no lapse counted;
  V  review_key / grade validation;
  D  migration 004 is additive (one CREATE TABLE + one CREATE INDEX, both IF NOT EXISTS);
  R  main.py registers exactly the three review routes, and the two POSTs go through the same-origin gate;
  C  (23-11-26; 08-12-26 three quotas) the caps: 100 chapter + 100 practice + AI 20..50 (default 30) a day, 60/40 young/older, 14-day maximum gap;
  G  (23-11-26) a resent grade: the press time `at` is validated, and one window SQL is shared by every reader.
Run: python3 gates/gate-srs-backend.py      (exit 1 on any FAIL; no service, no database)
     /var/tmp/pcstudy/gatevenv/bin/python3 gates/gate-srs-backend.py --live
        (23-11-26) adds the window checks on the ISOLATED gate DB `edu_study_gate` (never `edu_study`): SSH tunnel to
        nn:5432, one throwaway account (deleted at the end), 150 chapter + 120 practice + 50 AI due cards seeded,
        then the REAL SQL: 100 chapter = 60 young newest-first / 40 older lowest-recall-first, 100 practice = 60 / 40,
        30 AI = 18 / 12, separate quotas, the AI number set and clamped,
        held / heldBlocks / aiHeld sums, the run order interleaves AI cards, a resent grade changes nothing.
"""
import ast, importlib.util, json, re, sys
from datetime import datetime, timedelta, timezone
from pathlib import Path

BACKEND = Path(__file__).resolve().parent.parent / "app" / "backend"
sys.path.insert(0, str(BACKEND))
spec = importlib.util.spec_from_file_location("store", BACKEND / "store.py")
store = importlib.util.module_from_spec(spec); spec.loader.exec_module(store)
results = []


def check(cid, ok, detail=""):
    results.append(bool(ok)); print(f"{'PASS' if ok else 'FAIL'}  {cid}  {detail}")


NOW = datetime(2026, 10, 21, 12, 0, tzinfo=timezone.utc)
nx = store.srs_next
days = lambda s: (s["due_at"] - store.study_day_start(NOW)) / timedelta(days=1)   # 18-11-26: due at the study-day start

s1 = nx(None, "good", NOW)
check("S1 first good = next study day (midnight UTC+7), reps 1, ease unchanged", s1["interval_days"] == 1 and s1["reps"] == 1 and s1["ease"] == 2.5 and abs(days(s1) - 1) < 1e-9 and s1["due_at"].astimezone(store.STUDY_DAY_TZ).hour == 0, str(s1["interval_days"]))
s2 = nx(s1, "good", NOW)
check("S2 second good = 4 days", s2["interval_days"] == 4 and s2["reps"] == 2 and abs(days(s2) - 4) < 1e-9)
s3 = nx(s2, "good", NOW)
check("S3 third good = interval x ease (10)", abs(s3["interval_days"] - 10) < 1e-6, str(s3["interval_days"]))
check("S4 good intervals only grow", s1["interval_days"] < s2["interval_days"] < s3["interval_days"])
a = nx(s3, "again", NOW)
check("S5 again: reps 0, lapse +1, ease -0.2, due in 10 minutes", a["reps"] == 0 and a["lapses"] == 1 and a["ease"] == 2.3 and a["due_at"] == NOW + timedelta(minutes=10), str(a))
e = nx(s2, "easy", NOW)
check("S6 easy: ease +0.15 and longer than good", e["ease"] == 2.65 and e["interval_days"] > nx(s2, "good", NOW)["interval_days"], str(e["interval_days"]))
e0 = nx(None, "easy", NOW)
check("S7 first easy = 4 days", e0["interval_days"] == 4)
h = nx(s3, "hard", NOW)
check("S8 hard: ease -0.15, interval x1.2", h["ease"] == 2.35 and abs(h["interval_days"] - 10 * 1.2) < 1e-6, str(h))
c = None
for _ in range(20):
    c = nx(c, "again", NOW)
check("S9 ease never below 1.3", c["ease"] == 1.3 and c["lapses"] == 20)
c = {"ease": 2.5, "interval_days": 300, "reps": 9, "lapses": 0}
check("S10 interval capped at 14 days (23-11-26; was one year)", nx(c, "easy", NOW)["interval_days"] == 14 and nx(c, "good", NOW)["interval_days"] == 14 and store.SRS_MAX_DAYS == 14, str(nx(c, "easy", NOW)["interval_days"]))
check("S10b a 10-day card at ease 2.5: hard 12, good 14 (25 capped), easy 14 (34 capped)", [nx(s3, g, NOW)["interval_days"] for g in ("hard", "good", "easy")] == [12.0, 14, 14], str([nx(s3, g, NOW)["interval_days"] for g in ("hard", "good", "easy")]))
c7 = {"ease": 2.5, "interval_days": 4, "reps": 2, "lapses": 0}
check("S10c below the cap the ladder is unchanged: 4 d -> 10 d, 1 d -> 4 d", nx(c7, "good", NOW)["interval_days"] == 10 and nx({"ease": 2.5, "interval_days": 1, "reps": 1, "lapses": 0}, "good", NOW)["interval_days"] == 4)
check("S11 due_at is UTC and in the future for non-again grades", all(nx(s1, g, NOW)["due_at"] > NOW for g in ("hard", "good", "easy")))

fr, fw = store.review_first_seen(True, NOW), store.review_first_seen(False, NOW)
check("F1 first answered right: due the next study day", abs(days(fr) - 1) < 1e-9 and fr["reps"] == 1)
check("F2 first answered wrong: due in 10 minutes, no lapse counted, ease reset", fw["due_at"] == NOW + timedelta(minutes=10) and fw["lapses"] == 0 and fw["ease"] == 2.5 and fw["reps"] == 0)

for good in ("ch03-b05-q2", "ch40-b17-q10", "abc"):
    try: store.review_key(good); check(f"V-key ok {good}", True)
    except ValueError: check(f"V-key ok {good}", False)
for bad in ("", "ab", "x" * 65, "ch03 b05", "ch03/b05", None, "a;drop"):
    try: store.review_key(bad); check(f"V-key bad {bad!r}", False, "ACCEPTED")
    except ValueError: check(f"V-key bad {bad!r}", True, "rejected")
for bad in ("", "AGAIN", "ok", "bad"):
    try: nx(None, bad, NOW); check(f"V-grade bad {bad!r}", False, "ACCEPTED")
    except ValueError: check(f"V-grade bad {bad!r}", True, "rejected")

sql = (BACKEND / "migrations" / "004_review_cards.sql").read_text(encoding="utf-8")
code = "\n".join(l for l in sql.splitlines() if not l.strip().startswith("--"))
stmts = [x.strip() for x in code.split(";") if x.strip()]
check("D1 one CREATE TABLE IF NOT EXISTS review_cards + one CREATE INDEX IF NOT EXISTS", len(stmts) == 2 and stmts[0].startswith("CREATE TABLE IF NOT EXISTS review_cards") and stmts[1].startswith("CREATE INDEX IF NOT EXISTS"), f"{len(stmts)} statements")
check("D2 nothing destructive and no existing table touched", not re.search(r"\b(DROP|DELETE|UPDATE|TRUNCATE|ALTER|RENAME)\b", re.sub(r"ON DELETE CASCADE", "", code), re.I))
check("D3 FK to accounts with cascade", "REFERENCES accounts (id) ON DELETE CASCADE" in sql)

tree = ast.parse((BACKEND / "main.py").read_text(encoding="utf-8"))
routes = {}
for n in ast.walk(tree):
    if isinstance(n, ast.FunctionDef):
        for d in n.decorator_list:
            if isinstance(d, ast.Call) and isinstance(d.func, ast.Attribute) and d.func.attr in ("get", "post") and d.args and isinstance(d.args[0], ast.Constant) and str(d.args[0].value).startswith("/api/review/"):
                routes[(d.func.attr, d.args[0].value)] = ast.get_source_segment((BACKEND / "main.py").read_text(encoding="utf-8"), n)
check("R1 exactly the three review routes", set(routes) == {("post", "/api/review/seen"), ("post", "/api/review/grade"), ("get", "/api/review/due")}, str(sorted(routes)))
check("R2 both POSTs use the same-origin gate", all("_gate(req)" in src for (m, p), src in routes.items() if m == "post"))
# ---------------------------------------------------------------------------------- C / G (23-11-26)
check("C1 chapter 100, practice 100, AI default 30 in 20..50, young share 0.6", (store.REVIEW_PER_DAY, store.REVIEW_PRACTICE_PER_DAY, store.REVIEW_AI_PER_DAY, store.REVIEW_AI_MIN, store.REVIEW_AI_MAX, store.REVIEW_YOUNG_SHARE) == (100, 100, 30, 20, 50, 0.6))
bud3 = {"chapter": 100, "practice": 90, "ai": 30}
w = store.review_window_sql(bud3, practice=["ch21-b01"]); wh = store.review_window_sql(bud3, held=True, practice=["ch21-b01"])
per = "CASE quota WHEN 'ai' THEN 30 WHEN 'practice' THEN 90 ELSE 100 END"
check("C2 the window SQL has TWO parameters (account, module), inlines the three budgets, and the held variant is its complement", w.count("%s") == 2 and ("pos <= " + per) in w and ("pos > " + per) in wh and w.count("%s") == wh.count("%s") and "PARTITION BY quota" in w)
rank = store.review_rank_sql(["ch21-b01"])
check("C3 young = newest-created first; older = elapsed/interval first; each quota is its own partition", "DESC NULLS LAST" in rank and "created_at" in rank and "interval_days" in rank and "PARTITION BY CASE WHEN (question_key !~" in rank and "'ch21-b01'" in rank and "(reps <= 1)" in rank and "0.6" in rank and "0.4" in rank)
q0 = store.review_quota_sql([])
check("C3b a book without practice sets has no practice quota card", "WHEN FALSE THEN 'practice'" in q0)
check("C3c the AI number is clamped to 20..50, not refused", [store.prefs_update({"aiPerDay": v})["ai_review_per_day"] for v in (0, 19, 20, 35, 50, 99)] == [20, 20, 20, 35, 50, 50])
mig = (BACKEND / "migrations" / "009_ai_review_quota.sql").read_text(); down = (BACKEND / "migrations" / "rollback" / "009_ai_review_quota.down.sql").read_text()
mcode = "\n".join(l for l in mig.splitlines() if not l.startswith("--"))
check("C3d migration 009 is one additive idempotent column; the rollback drops it and the version row", "ADD COLUMN IF NOT EXISTS ai_review_per_day" in mcode and not re.search(r"\b(DROP|DELETE|UPDATE|TRUNCATE)\b", mcode) and "DROP COLUMN IF EXISTS ai_review_per_day" in down and "version = 9" in down)
src = (BACKEND / "store.py").read_text(encoding="utf-8")
body = lambda name: src.split(f"def {name}(", 1)[1].split("\ndef ", 1)[0]
check("C4 the badge, the chapter rows and the run read ONE window (review_window_sql)", all("review_window_sql(" in body(n) for n in ("review_due_page", "review_due_by_block", "review_due_in_blocks")) and "REVIEW_RANK_SQL" not in body("review_due_page") + body("review_due_in_blocks"))
check("C5 the quota state covers the three quotas; the AI one is his saved number", all(x in body("review_quota_state") for x in ("REVIEW_PER_DAY", "REVIEW_PRACTICE_PER_DAY", '["aiPerDay"]')) and store.REVIEW_QUOTAS == ("chapter", "practice", "ai"))
NOWU = datetime(2026, 11, 23, 12, 0, tzinfo=timezone.utc)
gm = store.review_grade_moment
at = NOWU - timedelta(minutes=5)
check("G1 a good press time is kept (resend-safe)", gm(at.isoformat().replace("+00:00", "Z"), NOWU) == (at, True))
check("G2 no / bad / naive / too old (8 d) / too far ahead (2 d) press time -> now, not sent", all(gm(v, NOWU) == (NOWU, False) for v in (None, "", "x", "2026-11-23T11:00:00", (NOWU - timedelta(days=8)).isoformat(), (NOWU + timedelta(days=2)).isoformat())))
check("G3 a press time a few seconds ahead (clock skew) is still kept as sent", gm((NOWU + timedelta(seconds=30)).isoformat(), NOWU)[1] is True)
check("G4 /api/review/grade passes `at` to store.review_grade", '.get("at")' in routes[("post", "/api/review/grade")])
check("G5 review_grade skips a grade already applied (duplicate)", "duplicate" in body("review_grade") and "last_reviewed_at" in body("review_grade"))


# ---------------------------------------------------------------------------------- --live (gate DB)
def live() -> None:
    import os, secrets, socket, subprocess, time
    env_path = Path(os.environ.get("SM_GATE_DB_ENV") or Path.home() / ".config/foxai/edu-study-gate-db.env")
    env_text = env_path.read_text(encoding="utf-8")
    if "EDU_DB_NAME=edu_study_gate" not in env_text.splitlines():
        check("L0 gate DB env points at edu_study_gate", False, str(env_path)); return
    db_port = int(re.search(r"^EDU_DB_PORT=(\d+)", env_text, re.M).group(1))
    os.environ["EDU_DB_ENV_PATH"] = str(env_path)
    run_env = {**os.environ}
    open_port = lambda p: socket.socket().connect_ex(("127.0.0.1", p)) == 0
    tunnel = None
    if not open_port(db_port):
        tunnel = subprocess.Popen(["ssh", "-N", "-o", "ExitOnForwardFailure=yes", "-o", "ConnectTimeout=10", "-L", f"127.0.0.1:{db_port}:127.0.0.1:5432", "nnt"])
        for _ in range(40):
            if open_port(db_port): break
            time.sleep(0.25)
    admin = lambda *a, stdin=None: subprocess.run([sys.executable, "-m", "admin", *a], cwd=BACKEND, env=run_env, input=stdin, capture_output=True, text=True)
    user = f"gate-srs-{secrets.token_hex(3)}"
    import db
    try:
        m = admin("migrate", "--no-backup")
        check("L1 gate DB migrated (rerun safe)", m.returncode == 0, (m.stdout + m.stderr).strip().replace("\n", " | ")[:160])
        made = admin("create-user", "--username", user, "--display-name", "Gate SRS", stdin=secrets.token_urlsafe(18) + "\n")
        acct = db.fetch_one("SELECT id FROM accounts WHERE username = %s", (user,))
        check("L2 throwaway account", made.returncode == 0 and acct is not None, (made.stdout + made.stderr).strip()[:100])
        if not acct: return
        aid, mod = int(acct["id"]), "gate-srs-book"
        now = datetime.now(timezone.utc)
        # chapter cards: 90 young (reps 1, created k minutes ago), 60 older (reps 3, interval 10, last reviewed 10 + i/2 days ago)
        # practice cards: 80 young + 40 older. AI cards: 30 young + 20 older. Every card is due (an hour ago). Older: bigger i = more overdue relative to its interval.
        rows = []
        for k in range(90): rows.append((f"ch01-b{k % 7 + 1:02d}-q{k + 1}", 1, 1.0, now - timedelta(minutes=k + 1), now - timedelta(days=3)))
        for i in range(60): rows.append((f"ch02-b{i % 5 + 1:02d}-q{i + 1}", 3, 10.0, now - timedelta(days=30), now - timedelta(days=10 + i / 2)))
        for k in range(80): rows.append((f"ch21-b01-q{k + 1}", 1, 1.0, now - timedelta(minutes=k + 1), now - timedelta(days=3)))
        for i in range(40): rows.append((f"ch22-b01-q{i + 1}", 3, 10.0, now - timedelta(days=30), now - timedelta(days=10 + i / 2)))
        store.review_practice = lambda module: ["ch21-b01", "ch22-b01"]     # the gate book is not on disk
        import practice_hold
        practice_hold.practice_blocks = lambda module: {}                   # ...so the hold is stubbed too (nothing held)
        for k in range(30): rows.append((f"ai-y{k:010d}", 1, 1.0, now - timedelta(minutes=k + 1), now - timedelta(days=3)))
        for i in range(20): rows.append((f"ai-o{i:010d}", 3, 10.0, now - timedelta(days=30), now - timedelta(days=10 + i / 2)))
        with db.connect() as conn:
            for key, reps, interval, created, last in rows:
                conn.execute("INSERT INTO review_cards (account_id, module_id, question_key, ease, interval_days, reps, lapses, due_at, last_reviewed_at, created_at)"
                             " VALUES (%s, %s, %s, 2.5, %s, %s, 0, now() - interval '1 hour', %s, %s)", (aid, mod, key, interval, reps, last, created))
        isai = lambda k: k.startswith("ai-")
        bud = store.review_budget(aid, mod)
        check("W1 fresh day: 100 chapter / 100 practice / 30 AI", bud == {"chapter": 100, "practice": 100, "ai": 30}, str(bud))
        sql_of = lambda b: f"SELECT question_key, reps, is_ai, quota, ord FROM {store.review_window_sql(b, practice=store.review_practice(mod))} ORDER BY ord, is_ai, question_key"
        win = db.fetch_all(sql_of(bud), (aid, mod))
        cnt = lambda q, young: sum(1 for r in win if r["quota"] == q and (r["reps"] <= 1) == young)
        check("W2 chapter window: 100 = 60 young + 40 older", (cnt("chapter", True), cnt("chapter", False)) == (60, 40), f"{cnt('chapter', True)}/{cnt('chapter', False)}")
        check("W2b practice window: its OWN 100 = 60 young + 40 older", (cnt("practice", True), cnt("practice", False)) == (60, 40), f"{cnt('practice', True)}/{cnt('practice', False)}")
        check("W3 AI window: 30 = 18 young + 12 older (own quota)", (cnt("ai", True), cnt("ai", False)) == (18, 12), f"{cnt('ai', True)}/{cnt('ai', False)}")
        young_ch = sorted((r["question_key"] for r in win if r["quota"] == "chapter" and r["reps"] <= 1), key=lambda k: int(k.rsplit("q", 1)[1]))
        check("W4 young chapter cards = the 60 NEWEST-created (q1..q60)", young_ch == [f"ch01-b{(n - 1) % 7 + 1:02d}-q{n}" for n in range(1, 61)])
        older_ch = {r["question_key"] for r in win if r["quota"] == "chapter" and r["reps"] > 1}
        check("W5 older chapter cards = the 40 lowest predicted recall (most overdue vs interval: i 20..59)", older_ch == {f"ch02-b{i % 5 + 1:02d}-q{i + 1}" for i in range(20, 60)})
        young_ai = {r["question_key"] for r in win if r["quota"] == "ai" and r["reps"] <= 1}
        check("W6 young AI cards = the 18 newest", young_ai == {f"ai-y{k:010d}" for k in range(18)})
        by = store.review_due_by_block(aid, mod)
        check("W7 dueCount 230 (100 + 100 + 30), aiDueCount 30, rows sum 230", by["dueCount"] == 230 and by["aiDueCount"] == 30 and sum(b["due"] for b in by["blocks"]) == 230, str({k: by[k] for k in ("dueCount", "aiDueCount")}))
        check("W8 held 50 chapter / 20 practice / 20 AI, caps 100 / 100 / 30", (by["held"], by["practiceWaiting"], by["aiHeld"], by["dailyCap"], by["practiceDailyCap"], by["aiDailyCap"]) == (50, 20, 20, 100, 100, 30), str((by["held"], by["practiceWaiting"], by["aiHeld"])))
        qs = by["quotas"]
        check("W8b quotas block: done / cap / due / held per quota", [(qs[q]["done"], qs[q]["cap"], qs[q]["due"], qs[q]["held"]) for q in store.REVIEW_QUOTAS] == [(0, 100, 100, 50), (0, 100, 100, 20), (0, 30, 30, 20)] and qs["practice"]["parked"] == 0, str(qs))
        hb = by["heldBlocks"]
        check("W9 heldBlocks sum 90 and the AI ones sit under block 'other'", sum(h["count"] for h in hb) == 90 and any(h["block"] == "other" and h["count"] == 20 for h in hb) and all(h.get("oldestDueAt") for h in hb), str(hb[:3]))
        page = store.review_due_page(aid, mod, 23)
        keys = [d["question"] for d in page["due"]]
        n_pr = sum(k.startswith(("ch21-", "ch22-")) for k in keys); n_ai = sum(isai(k) for k in keys)
        check("W10 run order mixes the three quotas in proportion (23 cards: about 10 / 10 / 3)", len(keys) == 23 and 8 <= n_pr <= 12 and 2 <= n_ai <= 4 and page["dueCount"] == 230, f"{len(keys) - n_pr - n_ai}/{n_pr}/{n_ai}")
        inb = store.review_due_in_blocks(aid, mod, ["other"], 99)
        allch = store.review_due_in_blocks(aid, mod, [b["block"] for b in by["blocks"] if b["quota"] == "chapter"], 500)
        allpr = store.review_due_in_blocks(aid, mod, ["ch21-b01", "ch22-b01"], 500)
        check("W11 due-in reads the SAME window: AI 30, chapter blocks 100, practice blocks 100", (inb["dueCount"], len(inb["due"]), allch["dueCount"], allpr["dueCount"]) == (30, 30, 100, 100), f"{inb['dueCount']}/{allch['dueCount']}/{allpr['dueCount']}")
        practice_hold.practice_blocks = lambda module: {"ch22-b01": 5}
        held_back = store.review_due_by_block(aid, mod)["quotas"]
        check("W11a a held practice block (chapter not studied) stays out of the practice quota; chapter and AI unmoved", (held_back["practice"]["due"], held_back["practice"]["parked"], held_back["chapter"]["due"], held_back["ai"]["due"]) == (80, 40, 100, 30), str(held_back["practice"]))
        practice_hold.practice_blocks = lambda module: {}
        # his AI number: saved per book, clamped
        low = store.save_prefs(aid, mod, store.prefs_update({"aiPerDay": 5}))
        lowb = store.review_budget(aid, mod)
        high = store.save_prefs(aid, mod, store.prefs_update({"aiPerDay": 99}))
        check("W11b aiPerDay 5 -> 20 and 99 -> 50, other prefs untouched; the budget follows", (low["aiPerDay"], lowb["ai"], high["aiPerDay"], store.review_budget(aid, mod)["ai"], high["sessionSize"], high["newPerDay"]) == (20, 20, 50, 50, 20, 20), str((low, high)))
        store.save_prefs(aid, mod, store.prefs_update({"aiPerDay": 20}))
        # grades: 5 AI + 3 chapter + 4 practice pressed 'good' today use up ONLY their own quota
        pressed = lambda q, n: [r["question_key"] for r in win if r["quota"] == q][:n]
        pressed_ai, pressed_ch, pressed_pr = pressed("ai", 5), pressed("chapter", 3), pressed("practice", 4)
        t0 = (datetime.now(timezone.utc)).isoformat()
        for k in pressed_ai + pressed_ch + pressed_pr: store.review_grade(aid, mod, k, "good", t0)
        bud2 = store.review_budget(aid, mod)
        check("W12 separate quotas: 5 AI + 3 chapter + 4 practice reviewed -> 97 / 96 / 15 left", bud2 == {"chapter": 97, "practice": 96, "ai": 15}, str(bud2))
        by2 = store.review_due_by_block(aid, mod)
        check("W13 after those: dueCount 208 (97 + 96 + 15), done 3 / 4 / 5", by2["dueCount"] == 208 and [by2["quotas"][q]["done"] for q in store.REVIEW_QUOTAS] == [3, 4, 5], str(by2["quotas"]))
        # resend: same press time again changes nothing; a later press time applies; no press time (old client) applies
        k = pressed_ch[0]
        before = db.fetch_one("SELECT ease, interval_days, reps, due_at, last_reviewed_at FROM review_cards WHERE account_id = %s AND module_id = %s AND question_key = %s", (aid, mod, k))
        again = store.review_grade(aid, mod, k, "easy", t0)
        after = db.fetch_one("SELECT ease, interval_days, reps, due_at, last_reviewed_at FROM review_cards WHERE account_id = %s AND module_id = %s AND question_key = %s", (aid, mod, k))
        check("W14 a RESENT grade (same press time) changes nothing and says duplicate", again.get("duplicate") is True and before == after, str(again))
        later = (datetime.now(timezone.utc) + timedelta(seconds=5)).isoformat()
        applied = store.review_grade(aid, mod, k, "good", later)
        check("W15 a later press time applies (reps +1)", applied.get("duplicate") is None and applied["reps"] == before["reps"] + 1, str(applied))
        reps_before = db.fetch_one("SELECT reps FROM review_cards WHERE account_id = %s AND module_id = %s AND question_key = %s", (aid, mod, pressed_ch[1]))["reps"]
        oldc = store.review_grade(aid, mod, pressed_ch[1], "good")
        check("W16 an old client (no press time) still applies (reps +1)", oldc.get("duplicate") is None and oldc["reps"] == reps_before + 1, str(oldc))
        check("W17 interval never above 14 days on the real path", db.fetch_one("SELECT max(interval_days) AS m FROM review_cards WHERE account_id = %s AND module_id = %s", (aid, mod))["m"] <= 14.0 + 1e-6)
        # ---- 23-11-26 AI panel: kind filter on due + stats, and the AI practice pool
        ai_kind = store.review_due_page(aid, mod, 50, "ai")
        bk_kind = store.review_due_page(aid, mod, 50, "book")
        check("P1 due kind=ai: only AI cards, inside the AI quota (15 left), total 50", ai_kind["dueCount"] == 15 and all(isai(d["question"]) for d in ai_kind["due"]) and ai_kind["total"] == 50, f"{ai_kind['dueCount']}/{ai_kind['total']}")
        check("P2 due kind=book: no AI card, chapter 97 + practice 96, total 270", bk_kind["dueCount"] == 193 and not any(isai(d["question"]) for d in bk_kind["due"]) and bk_kind["total"] == 270, f"{bk_kind['dueCount']}/{bk_kind['total']}")
        al_kind = store.review_due_page(aid, mod, 50)
        check("P3 due with no kind is unchanged (all three, 208)", al_kind["dueCount"] == 208 and al_kind["total"] == 320, f"{al_kind['dueCount']}/{al_kind['total']}")
        st_ai, st_bk, st_all = (store.review_stats(aid, mod, k) for k in ("ai", "book", "all"))
        check("P4 stats kind: ai 50 + book 270 = all 320 cards", (st_ai["total"], st_bk["total"], st_all["total"]) == (50, 270, 320), str((st_ai["total"], st_bk["total"], st_all["total"])))
        try:
            store.review_kind("nonsense"); bad = False
        except ValueError:
            bad = True
        check("P5 an unknown kind is refused (ValueError -> 400)", bad)
        with db.connect() as conn:
            for k in range(4):
                conn.execute("UPDATE review_cards SET body = %s::jsonb WHERE account_id = %s AND module_id = %s AND question_key = %s",
                             (json.dumps({"question": f"AI q{k}", "options": ["a", "b", "c"], "correct": 1}), aid, mod, f"ai-y{k:010d}"))
        pool = store.review_ai_cards(aid, mod)
        check("P6 AI pool = every AI card WITH a body (4 of 50), never a chapter card", pool["total"] == 4 and all(isai(c["question"]) and c["body"]["question"].startswith("AI q") for c in pool["cards"]), str(pool["total"]))
    finally:
        d = admin("delete-user", "--username", user, "--yes")
        check("L9 throwaway account and its cards deleted", d.returncode == 0, (d.stdout + d.stderr).strip()[:100])
        if tunnel: tunnel.terminate()


if "--live" in sys.argv:
    live()
sys.exit(0 if all(results) else 1)
