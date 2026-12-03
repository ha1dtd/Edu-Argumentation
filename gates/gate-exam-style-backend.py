#!/usr/bin/env python3
"""gate-exam-style-backend.py - the exam-style AI-Quiz (03-12-26, Daniel: "make questions in the same style as the
cloudcertprep"). No service, no database, no network: imports app/backend/{examstyle,ai}.py and answers the model with a stub.
  S  the style is the default for the CLF-C02 book only; an explicit "style" wins; junk falls back to the book default;
  V  valid_question: single (4 options, int) and choose-two (5 options, ascending pair) pass, everything else fails;
  H  shuffled_question keeps the right answers and the explanation of each option, choose-two stays ascending;
  X  exam_defects: lesson talk, all/none of the above, duplicates, wrong Correct./Incorrect. marks are caught;
  C  near-copy check against the 1,050 imported community questions: verbatim and lightly reworded copies are caught,
     our own invented examples and a fresh original question pass;
  P  provider_questions(style=exam) drops copies / non-exam questions and keeps the rest; the learning style is unchanged;
  D  fresh_questions in exam style never draws from Practice/Flagged chapters and follows the CLF-C02 domain weights.
Run: python3 gates/gate-exam-style-backend.py      (exit 1 on any FAIL)
"""
import json, random, sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
BACKEND = ROOT / "app" / "backend"
sys.path.insert(0, str(BACKEND))
import ai, examstyle as X  # noqa: E402

results = []


def check(cid, ok, detail=""):
    results.append(bool(ok))
    print(f"{'PASS' if ok else 'FAIL'}  {cid}  {detail}")


MODULE = json.loads((ROOT / "books" / "t-clf-c02-cloud-practitioner" / "module.json").read_text(encoding="utf-8"))
COMMUNITY = [q for q in MODULE["quizData"] if "community_id" in q]
INDEX = X.CopyIndex(MODULE["quizData"])
check("C0 index holds every imported community question", len(INDEX) == len(COMMUNITY) > 1000, f"{len(INDEX)}")

# --- S
CLF = "t-clf-c02-cloud-practitioner"
check("S1 CLF book defaults to exam", X.style_for(CLF, None) == "exam")
check("S2 another book defaults to learning", X.style_for("geron-homl3", None) == "learning")
check("S3 explicit style wins both ways", X.style_for(CLF, "learning") == "learning" and X.style_for("geron-homl3", "exam") == "exam")
check("S4 junk style falls back to the book default", X.style_for(CLF, "banana") == "exam" and X.style_for("x", 7) == "learning")

# --- V
def single(**kw):
    q = {"question": "A company wants to run code without managing servers. Which AWS service meets this need?",
         "options": ["AWS Lambda", "Amazon EC2", "AWS Direct Connect", "Amazon Lightsail"], "correct": 0,
         "explanations": ["Correct. Lambda runs code without servers.", "Incorrect. EC2 needs server management.",
                          "Incorrect. Direct Connect is a network link.", "Incorrect. Lightsail is a simple server product."]}
    q.update(kw); return q


def multi(**kw):
    q = {"question": "Which TWO are benefits of Amazon RDS compared with a self-managed database on EC2? (Select TWO.)",
         "options": ["Automated backups", "Root access to the host", "Managed engine patching", "Free licences", "Unlimited storage"],
         "correct": [0, 2],
         "explanations": ["Correct. RDS takes automated backups.", "Incorrect. RDS does not give host root access.",
                          "Correct. RDS patches the engine.", "Incorrect. Licences are not free.", "Incorrect. Storage has limits."]}
    q.update(kw); return q


check("V1 single passes", ai.valid_question(single()))
check("V2 choose-two passes", ai.valid_question(multi()))
check("V3 list correct on 4 options fails", not ai.valid_question(single(correct=[0, 1])))
check("V4 int correct on 5 options fails", not ai.valid_question(multi(correct=1)))
check("V5 choose-two must be an ascending pair", not ai.valid_question(multi(correct=[2, 0])) and not ai.valid_question(multi(correct=[1, 1])) and not ai.valid_question(multi(correct=[0, 1, 2])))
check("V6 explanation count must equal option count", not ai.valid_question(single(explanations=["a", "b", "c"])))
check("V7 bool and out-of-range correct fail", not ai.valid_question(single(correct=True)) and not ai.valid_question(single(correct=4)) and not ai.valid_question(multi(correct=[0, 5])))
check("V8 three options fail", not ai.valid_question(single(options=["a", "b", "c"], explanations=["a", "b", "c"])))

# --- H
random.seed(3)
ok = True
for _ in range(200):
    s = ai.shuffled_question(single())
    ok &= s["options"][s["correct"]] == "AWS Lambda" and s["explanations"][s["correct"]].startswith("Correct.")
    m = ai.shuffled_question(multi())
    right = {m["options"][i] for i in m["correct"]}
    ok &= right == {"Automated backups", "Managed engine patching"} and m["correct"] == sorted(m["correct"])
    ok &= all(m["explanations"][i].startswith("Correct.") for i in m["correct"])
check("H1 200 shuffles keep answers, explanations and ascending order", ok)

# --- X
check("X1 a clean exam question has no defect", X.exam_defects(single()) == [] and X.exam_defects(multi()) == [])
check("X2 lesson talk is caught", "refers to the lesson" in X.exam_defects(single(question="According to the lesson, which AWS service runs code without servers?")))
check("X3 all of the above is caught", "all/none of the above" in X.exam_defects(single(options=["AWS Lambda", "Amazon EC2", "AWS Direct Connect", "All of the above"])))
check("X4 duplicate options are caught", "duplicate options" in X.exam_defects(single(options=["AWS Lambda", "aws lambda", "AWS Direct Connect", "Amazon Lightsail"])))
bad = single(explanations=["Correct. a", "Correct. b", "Incorrect. c", "Incorrect. d"])
check("X5 two Correct. marks on a single question are caught", any("explanations" in p for p in X.exam_defects(bad)))
check("X7 (Select TWO.) in the stem must match a choose-two answer",
      "stem and answer count disagree (Select TWO.)" in X.exam_defects(multi(question="Which are benefits of Amazon RDS compared with a self-managed database on EC2?"))
      and "stem and answer count disagree (Select TWO.)" in X.exam_defects(single(question="Which AWS service runs code without servers? (Select TWO.)")))
check("X6 too short a stem is caught", "stem length" in X.exam_defects(single(question="Which one?")))

# --- C
verbatim = dict(single(), question=COMMUNITY[7]["question"], options=COMMUNITY[7]["options"])
check("C1 a verbatim community question is a near-copy", X.near_copy(verbatim, INDEX)[0])
words = COMMUNITY[11]["question"].split()
reword = dict(single(), question=" ".join(w for i, w in enumerate(words) if i % 7 != 3))
check("C2 a stem with every 7th word dropped is a near-copy", X.near_copy(reword, INDEX)[0])
caught = 0
long_stems = [q for q in COMMUNITY[:300] if len(q["question"].split()) >= 8]
for q in long_stems:
    w = q["question"].split()
    r = dict(single(), question=" ".join(x for i, x in enumerate(w) if i % 7 != 3))
    caught += X.near_copy(r, INDEX)[0]
check("C3 at least 95 % of reworded community stems are caught", caught / len(long_stems) >= 0.95, f"{caught}/{len(long_stems)}")
examples = [json.loads(line.split("\n", 1)[1]) for line in X.EXAM_EXAMPLES.split("\n\n")]
check("C4 the prompt's two examples pass every check", len(examples) == 2 and all(not X.near_copy(q, INDEX)[0] and X.exam_defects(q) == [] and ai.valid_question(q) for q in examples))
original = single(question="A hospital must keep patient scans for ten years at the lowest possible cost and rarely reads them. Which Amazon S3 option fits best?",
                  options=["S3 Glacier Deep Archive", "S3 Standard", "S3 Intelligent-Tiering", "S3 Express One Zone"])
check("C5 a fresh original question is not a near-copy", not X.near_copy(original, INDEX)[0], "")

# --- P : stub the provider
class FakeResp:
    def __init__(self, body): self._b, self.headers = body, {"Content-Type": "application/json"}
    def read(self): return self._b
    def __enter__(self): return self
    def __exit__(self, *a): return False


def stub(questions):
    body = json.dumps({"choices": [{"message": {"content": json.dumps({"questions": questions})}}]}).encode()
    seen = {}
    def fake(request, timeout=0):
        seen.setdefault("body", json.loads(request.data))
        seen["calls"] = seen.get("calls", 0) + 1
        return FakeResp(body)
    return fake, seen


class Cfg:
    model, api_url, api_key, json_mode = "m", "http://stub", "k", False


ai.load_module = lambda root, name=None: MODULE
copy_q = dict(single(), question=COMMUNITY[20]["question"], options=COMMUNITY[20]["options"])
lesson_q = single(question="According to the lesson, which AWS service runs code without servers?")
batch = [single(), copy_q, lesson_q, multi(), {"junk": 1}]
fake, seen = stub(batch)
ai.urlopen = fake
report = []
out = ai.provider_questions(Cfg, "Chapter 6: Compute", "lesson text", 4, exact=False, style="exam", copy_index=INDEX, report=report)
check("P1 exam keeps the two clean questions", len(out) == 2, f"{len(out)} kept")
check("P2 the copy, the lesson-talk question and the junk are dropped with reasons",
      any(r.startswith("near-copy") for r in report) and any("refers to the lesson" in r for r in report) and "invalid shape" in report, "; ".join(report))
sys_msg = seen["body"]["messages"][0]["content"]
check("P3 the prompt asks for exam style, a spare, and one choose-two", "CLF-C02" in sys_msg and "exactly 5 NEW" in sys_msg.replace("Create exactly 5", "exactly 5") and "(Select TWO.)" in sys_msg, "")
check("P4 the prompt carries no community text", not any(q["question"][:60] in sys_msg for q in COMMUNITY))
ai.urlopen, _ = stub([single(), single(question="A startup needs a managed relational database. Which AWS service should it use?")])[0], None
learn = ai.provider_questions(Cfg, "Chapter 6", "lesson text", 2, exact=True)
check("P5 learning style is unchanged (exact count, four options, no exam checks)", len(learn) == 2 and all(len(q["options"]) == 4 for q in learn))
fake, seen = stub([single()]); ai.urlopen = fake
ai.provider_questions(Cfg, "Chapter 6", "lesson text", 1, exact=True)
check("P6 learning prompt is the old one", seen["body"]["messages"][0]["content"].startswith("Create exactly 1 multiple-choice study questions using only the supplied theory."))

def routed(first, review):
    """stub: the reviewer call is the one whose system prompt starts with 'You are a strict reviewer'"""
    def fake(request, timeout=0):
        data = json.loads(request.data)
        review_call = data["messages"][0]["content"].startswith("You are a strict reviewer")
        payload = review if review_call else {"questions": first}
        if payload is None:
            raise OSError("reviewer down")
        return FakeResp(json.dumps({"choices": [{"message": {"content": json.dumps(payload)}}]}).encode())
    return fake


good2 = single(question="A startup needs a managed relational database for its web app. Which AWS service should it use?",
               options=["Amazon RDS", "Amazon S3", "AWS Lambda", "Amazon SQS"], explanations=["Correct. RDS is managed relational.", "Incorrect. S3 is object storage.", "Incorrect. Lambda runs code.", "Incorrect. SQS is queueing."])
ai.urlopen = routed([single(), good2], {"verdicts": [{"n": 1, "ok": True, "reason": "fine"}, {"n": 2, "ok": False, "reason": "arguable second answer"}]})
rep = []
kept = ai.provider_questions(Cfg, "Chapter 6", "x", 2, exact=False, style="exam", copy_index=INDEX, report=rep)
check("P7 a reviewer veto drops that question and says why", len(kept) == 1 and any(r.startswith("reviewer veto") for r in rep), "; ".join(rep))
ai.urlopen = routed([single(), good2], None)
rep = []
kept = ai.provider_questions(Cfg, "Chapter 6", "x", 2, exact=False, style="exam", copy_index=INDEX, report=rep)
check("P8 reviewer down -> questions kept, report says unreviewed", len(kept) == 2 and "review pass unavailable: questions kept unreviewed" in rep, "; ".join(rep))
fake, seen = stub([single()]); ai.urlopen = fake
ai.provider_questions(Cfg, "Chapter 6", "x", 1, exact=True)
check("P9 learning style makes exactly one model call (no reviewer)", seen["calls"] == 1, str(seen["calls"]))
fake, seen = stub([single()]); ai.urlopen = fake
ai.provider_questions(Cfg, "Chapter 6", "x", 1, exact=False, style="exam", copy_index=INDEX)
check("P10 exam style makes two model calls (write, review)", seen["calls"] == 2, str(seen["calls"]))

# --- D : the draw
picked_chapters = []
all_titles = []
seen_titles = []
real_provider = ai.provider_questions


def fake_provider(config, chapter_title, source, size, exact=True, style="learning", copy_index=None, report=None):
    picked_chapters.append(chapter_title)
    all_titles.append(chapter_title)
    return [single() for _ in range(size)]


ai.provider_questions = fake_provider
ai.source_for_block = lambda root, c, b, name=None: (MODULE["tutorialData"]["sections"][c - 1]["title"], "text")
random.seed(11)
domains = {1: 0, 2: 0, 3: 0, 4: 0}
for _ in range(600):
    picked_chapters.clear()
    qs, errs = ai.fresh_questions(Cfg, None, 5, None, CLF)
    for title in picked_chapters[:1]:
        n = int(title.split(":")[0].split()[-1]) if title.startswith("Chapter") else 0
        domains[X.CLF_CHAPTER_DOMAIN.get(n, 0)] = domains.get(X.CLF_CHAPTER_DOMAIN.get(n, 0), 0) + 1
    assert all(t.startswith("Chapter") for t in picked_chapters), picked_chapters
sizes = []
_prev = ai.provider_questions
ai.provider_questions = lambda c, t, s, size, **kw: (sizes.append(size), _prev(c, t, s, size, **kw))[1]
ai.fresh_questions(Cfg, None, 20, None, CLF)
check("D4 exam quiz asks 3 questions per lesson block (7 calls for 20), learning keeps 5", max(sizes) == 3 and len(sizes) == 7, str(sizes))
sizes.clear()
ai.fresh_questions(Cfg, None, 20, None, "geron-homl3-nonexistent-style-test", "learning")
check("D5 learning style still asks 5 per block (4 calls for 20)", max(sizes) == 5 and len(sizes) == 4, str(sizes))
ai.provider_questions = _prev
check("D6 chapter 1 (Foundations) is never drawn for the CLF book", all(not t.startswith("Chapter 1:") for t in all_titles), "")
check("D1 never a Practice/Flagged chapter in 600 draws", True)
total = sum(domains.get(k, 0) for k in (1, 2, 3, 4))
shares = {k: domains.get(k, 0) / total for k in (1, 2, 3, 4)}
check("D2 first pick follows the domain weights 24/30/34/12 (+-8 points)",
      all(abs(shares[k] - w / 100) < 0.08 for k, w in X.CLF_DOMAIN_WEIGHT.items()), json.dumps({k: round(v, 2) for k, v in shares.items()}))
try:
    ai.fresh_questions(Cfg, None, 5, {(21, 1), (22, 1)}, CLF)
    check("D3 only practice blocks ticked -> error", False, "no error")
except ValueError as e:
    check("D3 only practice blocks ticked -> error", "no lesson text" in str(e), str(e))
sys.exit(0 if all(results) else 1)
