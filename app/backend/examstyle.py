"""Exam-style AI-Quiz questions (03-12-26).

Daniel (USER ORDER 03-12-26): the AI-Quiz questions for the CLF-C02 book should read like the CloudCertPrep
community questions (exam style), not like our own teaching questions, so he can review with them until the exam.

This module holds everything that is specific to that style, so ai.py only switches on it:

* which books use it by default (EXAM_STYLE_BOOKS) and how a request may override it (style_for);
* the system prompt (exam_instruction) - the STYLE is described in words and with two invented examples,
  never with community text, so the model has nothing to copy;
* the exam-style checks a question must pass (exam_defects);
* the near-copy check against the imported community questions of the book (CopyIndex / near_copy);
* the CLF-C02 domain weights used to spread a fresh quiz over the exam domains (domain_weight).

No schema change, no new route: /api/quiz and /api/quiz/fresh accept an optional "style" ("exam" or
"learning"); without it a book in EXAM_STYLE_BOOKS gets "exam" and every other book keeps "learning".
"""
from __future__ import annotations

import difflib
import re
from typing import Any

EXAM_STYLE_BOOKS = frozenset({"t-clf-c02-cloud-practitioner"})
STYLES = ("exam", "learning")
EXAM_SKIP_CHAPTERS = {"t-clf-c02-cloud-practitioner": frozenset({1})}   # Foundations is generic computing, not AWS exam content
EXAM_QUESTIONS_PER_SECTION = 3   # fewer per lesson block than the learning quiz (5): a 20-question quiz then spans ~7 topics

# --- near-copy thresholds (calibrated on the imported bank, see the exam-style report) ----------------------
# A stem is compared as a word sequence (difflib ratio), so dropped or swapped words do not hide a copy.
STEM_COPY = 0.70          # stems this alike (8+ words) = the same question reworded
STEM_LIKE = 0.50          # a similar stem ...
OPTIONS_LIKE = 0.60       # ... plus nearly the same set of options = a copy of the question
SHORT_STEM_WORDS = 8      # shorter stems ("What is an Availability Zone?") legitimately repeat; options decide

_WORD = re.compile(r"[a-z0-9]+")


def style_for(book: str | None, requested: Any) -> str:
    """"exam" or "learning". An explicit valid request wins; otherwise the book decides."""
    if isinstance(requested, str) and requested.strip().lower() in STYLES:
        return requested.strip().lower()
    return "exam" if book in EXAM_STYLE_BOOKS else "learning"


# --- CLF-C02 domains ---------------------------------------------------------------------------------------
# Official exam guide weights: Cloud Concepts 24 %, Security and Compliance 30 %, Cloud Technology and
# Services 34 %, Billing, Pricing and Support 12 %. Chapter -> domain for the t-clf-c02 book (chapter titles).
CLF_DOMAIN_WEIGHT = {1: 24, 2: 30, 3: 34, 4: 12}
CLF_CHAPTER_DOMAIN = {
    1: 1, 3: 1, 5: 1, 16: 1, 17: 1,
    10: 2, 11: 2, 12: 2, 13: 2,
    2: 3, 4: 3, 6: 3, 7: 3, 8: 3, 9: 3, 14: 3, 15: 3,
    18: 4, 19: 4, 20: 4,
}


def is_study_chapter(title: str) -> bool:
    """Practice sets and flagged-question chapters hold only a header (the questions live in quizData), so a
    fresh quiz must never be drawn from them."""
    return not re.match(r"\s*(practice|flagged)\b", title or "", re.I)


def domain_weights(module_id: str, sections: list[dict[str, Any]], pool: list[tuple[int, int]]) -> list[float]:
    """One sampling weight per (chapter, block): the domain weight shared by the blocks of that domain.
    Unknown book -> uniform."""
    if module_id not in EXAM_STYLE_BOOKS:
        return [1.0] * len(pool)
    per_domain: dict[int, int] = {}
    for chapter, _ in pool:
        domain = CLF_CHAPTER_DOMAIN.get(chapter)
        per_domain[domain] = per_domain.get(domain, 0) + 1
    return [CLF_DOMAIN_WEIGHT.get(CLF_CHAPTER_DOMAIN.get(chapter), 25) / per_domain[CLF_CHAPTER_DOMAIN.get(chapter)]
            for chapter, _ in pool]


# --- the prompt ----------------------------------------------------------------------------------------------
EXAM_EXAMPLES = (
    'Example of a single-answer question (invented for this prompt):\n'
    '{"question": "A retail company stores product photos that customers download a few times a year. '
    'The company wants the lowest storage cost and can accept a short retrieval delay. '
    'Which Amazon S3 storage class meets these requirements?", '
    '"options": ["S3 Standard", "S3 Glacier Flexible Retrieval", "S3 Express One Zone", "S3 Outposts"], '
    '"correct": 1, "explanations": ["Incorrect. S3 Standard suits frequently accessed data and costs more per GB.", '
    '"Correct. S3 Glacier Flexible Retrieval is a low-cost archive class for data that is rarely read and can wait minutes to hours.", '
    '"Incorrect. S3 Express One Zone is built for single-digit-millisecond access, which is the opposite of archive.", '
    '"Incorrect. S3 Outposts keeps S3 on premises and is not a cost-saving storage class."]}\n\n'
    'Example of a choose-two question (invented for this prompt):\n'
    '{"question": "A company is moving a database to AWS and wants to reduce its operational work. '
    'Which tasks does AWS handle when the company uses Amazon RDS? (Select TWO.)", '
    '"options": ["Patching the database engine software", "Writing the application\'s SQL queries", '
    '"Running automated backups", "Granting database users access to tables", "Designing the table schema"], '
    '"correct": [0, 2], "explanations": ["Correct. Amazon RDS applies engine patches as a managed service.", '
    '"Incorrect. Application queries are written by the customer.", '
    '"Correct. Amazon RDS takes automated backups on a schedule the customer sets.", '
    '"Incorrect. Access to data is managed by the customer.", '
    '"Incorrect. The customer designs the schema."]}'
)


def exam_instruction(count: int, choose_two: int) -> str:
    singles = count - choose_two
    mix = (f"Exactly {choose_two} of the {count} questions must be choose-two questions "
           f"(five options, correct is a list of two positions, the question ends with (Select TWO.)); "
           f"the other {singles} are single-answer questions (four options, correct is one position). "
           if choose_two else
           f"All {count} questions are single-answer questions (four options, correct is one position). ")
    return (
        f"You write practice questions for the AWS Certified Cloud Practitioner exam (CLF-C02) in the style of the real "
        f"exam. Create exactly {count} NEW questions on the topic of the supplied lesson. "
        "Return a JSON object with a questions array. Every question has question (string), options (array of strings), "
        "correct (zero-based position, or a list of two positions for choose-two) and explanations (one string per option).\n\n"
        "STYLE (follow it closely):\n"
        "- About 60 percent of the questions start from a short business scenario of one or two sentences "
        "(\"A company wants to...\", \"A startup is...\", \"A developer needs to...\") and end with a plain question such as "
        "\"Which AWS service meets these requirements?\". The rest are direct: \"Which AWS service provides...?\", "
        "\"What is the benefit of...?\", \"Under the shared responsibility model, which is the customer's responsibility?\".\n"
        "- The stem is one to three sentences, usually 80 to 220 characters. It states a need or a constraint "
        "(cost, availability, security, effort, speed) that selects ONE best answer. Never ask 'which is NOT'. "
        "Never refer to 'the lesson', 'the text', 'the evidence' or 'the passage'.\n"
        "- Options are short: a service name or a phrase of 2 to 8 words, in the same grammatical form, about the same length. "
        "All options are real AWS services, features or concepts at the same level. Distractors are real services that a "
        "candidate could confuse with the right one (same category, similar name or purpose), each wrong for one clear reason. "
        "Never use 'All of the above' or 'None of the above'. Never invent a service or a feature.\n"
        "- Exactly one option is clearly best (or exactly two for choose-two), supported by AWS documentation. "
        "Before you write a question, check every option against AWS documentation: in a choose-two question exactly two options "
        "are true for the stem and the other three are clearly false for it - never a third true statement (if a topic has "
        "four true items, do not ask for two of them). In a single-answer question the three wrong options must be wrong for a "
        "stated reason, not merely less good. Spread the position of the right answer; do not favour the first.\n"
        "- Distractors must tempt a candidate who half-remembers the topic: real AWS services or concepts from the same "
        "category as the right answer (for 'which gateway type' offer other gateway types; for 'which pricing model' offer other "
        "pricing models). Never use jokes, absurd options, options from another category, or negations of the right answer.\n"
        "- explanations has one entry per option, in option order. Each starts with \"Correct.\" or \"Incorrect.\" and gives "
        "one or two sentences: why it is right, or what that service really does and why it does not fit.\n"
        "- Every question is about AWS: an AWS service, feature, principle, pricing or support rule, or the AWS cloud model. "
        "Never ask a generic computing question (what a client or API is, what encryption is); if the lesson is general "
        "background, ask how it applies on AWS. Use only real AWS names; if you are not sure a feature exists, ask about another.\n"
        "- If two options could both be argued right, replace one of them.\n"
        "- Cover the exam level only: foundational, no code, no command syntax, no architecture design questions.\n"
        "- The questions must be ORIGINAL. Use the style described here, never reproduce or lightly reword a published "
        "practice question, and do not vary one question you already wrote. Each of the questions tests a different fact.\n"
        f"- {mix}\n\n"
        "Use the supplied lesson as the topic and as the source of the facts. You may add widely documented AWS facts "
        "that are consistent with it, but the correct answer must be true according to current AWS documentation.\n\n"
        + EXAM_EXAMPLES
    )


def verify_instruction() -> str:
    return (
        "You are a strict reviewer of AWS Certified Cloud Practitioner (CLF-C02) practice questions. For each numbered question "
        "decide whether it is sound: (1) the marked option(s) are correct according to AWS documentation; (2) no other option is "
        "also correct or arguably correct for the stem; (3) every AWS service or feature named exists and is described correctly; "
        "(4) the wrong options are plausible cloud or AWS concepts, not absurd or from another category; (5) it is about AWS, "
        "not generic computing. Return only a JSON object {\"verdicts\": [{\"n\": 1, \"ok\": true, \"reason\": \"short\"}, ...]} "
        "with one verdict per question. Mark ok false when any check fails."
    )


def verify_prompt(questions: list[dict[str, Any]]) -> str:
    lines: list[str] = []
    for number, question in enumerate(questions, 1):
        marked = question["correct"] if isinstance(question["correct"], list) else [question["correct"]]
        lines.append(f"Question {number}: {question['question']}")
        for position, option in enumerate(question["options"]):
            lines.append(f"  {'ABCDE'[position]}{' (marked correct)' if position in marked else ''}: {option}")
    return "\n".join(lines)


# --- the checks ------------------------------------------------------------------------------------------------
_META = re.compile(r"\b(the (lesson|text|evidence|passage|theory|supplied)|according to the (lesson|text|evidence))\b", re.I)
_BLANKET = re.compile(r"\b(all|none) of the (above|these)\b|\bboth (a|b) and\b", re.I)


def exam_defects(question: dict[str, Any]) -> list[str]:
    """Why a (shape-valid) question is not exam style; [] when it passes."""
    problems: list[str] = []
    stem = question["question"]
    options = question["options"]
    correct = question["correct"]
    if len(stem) < 25 or len(stem) > 420:
        problems.append("stem length")
    if _META.search(stem) or any(_META.search(o) for o in options):
        problems.append("refers to the lesson")
    if any(_BLANKET.search(o) for o in options):
        problems.append("all/none of the above")
    folded = [" ".join(_WORD.findall(o.lower())) for o in options]
    if len(set(folded)) != len(folded):
        problems.append("duplicate options")
    if max(len(o) for o in options) > 140:
        problems.append("option too long")
    if isinstance(correct, list):
        if len(options) != 5 or len(correct) != 2:
            problems.append("choose-two needs 5 options and 2 answers")
    elif len(options) != 4:
        problems.append("single answer needs 4 options")
    asks_two = bool(re.search(r"select (two|2)\b", stem, re.I))
    if asks_two != isinstance(correct, list):
        problems.append("stem and answer count disagree (Select TWO.)")
    wanted = 2 if isinstance(correct, list) else 1
    marks = [e for e in question["explanations"] if re.match(r"\s*correct\b", e, re.I)]
    if len(marks) != wanted:
        problems.append("explanations do not mark exactly the right options")
    return problems


# --- near-copy check -----------------------------------------------------------------------------------------
def _words(text: str) -> list[str]:
    return _WORD.findall(text.lower())


def _jaccard(a: frozenset[str], b: frozenset[str]) -> float:
    if not a or not b:
        return 0.0
    return len(a & b) / len(a | b)


class CopyIndex:
    """The stems and option sets of the imported community questions of one book."""

    def __init__(self, quiz_data: list[Any]) -> None:
        self.items: list[tuple[list[str], frozenset[str], frozenset[str], str]] = []
        for entry in quiz_data:
            if not isinstance(entry, dict) or "community_id" not in entry:
                continue
            stem, options = entry.get("question"), entry.get("options")
            if not isinstance(stem, str) or not isinstance(options, list):
                continue
            words = _words(stem)
            self.items.append((words, frozenset(words),
                               frozenset(" ".join(_words(str(o))) for o in options), str(entry.get("community_id"))))

    def __len__(self) -> int:
        return len(self.items)


def near_copy(question: dict[str, Any], index: CopyIndex) -> tuple[bool, str]:
    """(True, reason) when the question copies or lightly rewords a community question."""
    if not len(index):
        return False, ""
    words = _words(question["question"])
    wordset = frozenset(words)
    options = frozenset(" ".join(_words(o)) for o in question["options"])
    for c_words, c_set, c_options, cid in index.items:
        if _jaccard(wordset, c_set) < 0.35:        # cheap prefilter: nothing close shares fewer words
            continue
        ratio = difflib.SequenceMatcher(None, words, c_words, autojunk=False).ratio()
        long_stem = min(len(words), len(c_words)) >= SHORT_STEM_WORDS
        if long_stem and ratio >= STEM_COPY:
            return True, f"stem {ratio:.2f} like community {cid}"
        if ratio >= STEM_LIKE:
            option_sim = _jaccard(options, c_options)
            if option_sim >= OPTIONS_LIKE:
                return True, f"stem {ratio:.2f} + options {option_sim:.2f} like community {cid}"
    return False, ""
