"""Turns the runner's output into eval/report.md.

    npm run eval && npm run eval:redaction
    python3 eval/metrics.py

Reads eval/out/predictions.jsonl and eval/out/redaction.jsonl. Standard library only.
"""

import json
from collections import Counter
from pathlib import Path

OUT = Path("eval/out")
REPORT = Path("eval/report.md")
SUSPICIOUS = 40
DANGER = 70
MODES = [("l1", "Layer 1 (list row only)"), ("rules", "Rules on the open message"),
         ("model", "Model alone"), ("full", "Rules and model (what the user sees)")]
STRUCTURED = ["ID_NUMBER", "CARD", "BANK_ACCOUNT", "EMAIL", "PHONE"]

# What to keep in mind about each public set when reading its numbers.
NOTES = {
    "phishing_pot": "phishing_pot: real phishing from 2026, but it also holds spam and scams that "
                    "are not phishing in the narrow sense.",
    "spamassassin_easy": "spamassassin: real legitimate mail, but from 2002 and 2003. Mail today "
                         "looks different, which may make it easier to tell apart from 2026 phishing.",
    "zenodo_validation": "zenodo_validation: short texts with no sender, subject or real links, "
                         "partly generated, so the rules have almost nothing to work with.",
}


def read(path):
    with open(path, encoding="utf-8") as f:
        return [json.loads(line) for line in f if line.strip()]


def pct(part, whole):
    return f"{100 * part / whole:.1f}%" if whole else "-"


def confusion(rows, mode, threshold):
    tp = fp = fn = tn = 0
    for row in rows:
        flagged = row[mode] >= threshold
        if row["label"] == "phishing":
            tp += flagged
            fn += not flagged
        else:
            fp += flagged
            tn += not flagged
    return tp, fp, fn, tn


def metrics_row(name, rows, mode, threshold):
    tp, fp, fn, tn = confusion(rows, mode, threshold)
    precision = tp / (tp + fp) if tp + fp else 0
    recall = tp / (tp + fn) if tp + fn else 0
    f1 = 2 * precision * recall / (precision + recall) if precision + recall else 0
    return (f"| {name} | {len(rows)} | {tp} | {fp} | {fn} | {tn} | {pct(tp, tp + fn)} "
            f"| {pct(fp, fp + tn)} | {pct(tp, tp + fp)} | {f1:.2f} |")


def percentile(values, p):
    values = sorted(values)
    if not values:
        return None
    return values[min(len(values) - 1, int(p / 100 * len(values)))]


def detection(lines, rows):
    phishing = [r for r in rows if r["label"] == "phishing"]
    legit = [r for r in rows if r["label"] == "legit"]
    count = Counter((r["lang"], r["label"]) for r in rows)
    lines += ["## Detection", "",
              f"{len(rows)} messages: {len(phishing)} phishing and {len(legit)} legitimate. "
              f"Hebrew {count['he', 'phishing']} + {count['he', 'legit']}, "
              f"English {count['en', 'phishing']} + {count['en', 'legit']}. "
              f"Sources: {dict(Counter(r['source'] for r in rows))}.", "",
              f"{pct(sum(r['source'] == 'written' for r in rows), len(rows))} of the messages were "
              "written by the team, and the same team wrote the rules, so results on them are "
              "likely better than on real mail.", ""]
    sources = {r["source"] for r in rows}
    lines += [f"- {note}" for source, note in NOTES.items() if source in sources]
    lines += ["", f"A message counts as flagged at a score of {SUSPICIOUS} or more "
              f"(and, in the second table of each part, {DANGER} or more).", ""]

    header = ["| Set | Messages | TP | FP | FN | TN | Recall | False alarms | Precision | F1 |",
              "|---|---|---|---|---|---|---|---|---|---|"]
    for mode, title in MODES:
        scored = [r for r in rows if r[mode] is not None]
        lines += [f"### {title}", ""]
        if mode == "model":
            lines += [f"Only the {len(scored)} messages the model answered.", ""]
        for threshold in (SUSPICIOUS, DANGER):
            lines += [f"Threshold {threshold}:", ""] + header
            lines.append(metrics_row("All", scored, mode, threshold))
            for lang in ("he", "en"):
                lines.append(metrics_row(lang, [r for r in scored if r["lang"] == lang],
                                         mode, threshold))
            contacts = [r for r in scored if r["set"] == "contacts"]
            if contacts:
                lines.append(metrics_row("Contacts", contacts, mode, threshold))
            for source in sorted({r["source"] for r in scored}):
                lines.append(metrics_row(source, [r for r in scored if r["source"] == source],
                                         mode, threshold))
            lines.append("")

    early = [r for r in phishing if r["l1"] >= SUSPICIOUS]
    confirmed = [r for r in early if r["full"] >= SUSPICIOUS]
    only_open = [r for r in phishing if r["l1"] < SUSPICIOUS <= r["full"]]
    lines += ["### Between the layers", "",
              f"- Layer 1 flagged {len(early)} of {len(phishing)} phishing messages before opening; "
              f"the full check confirmed {len(confirmed)} of them.",
              f"- {len(only_open)} phishing messages were caught only when opened.", ""]

    statuses = Counter(r["llmStatus"] for r in rows)
    times = [r["ms"] for r in rows if r["ms"] is not None]
    lines += ["### Model calls", "",
              "| Status | Messages |", "|---|---|"]
    lines += [f"| {status} | {n} |" for status, n in statuses.most_common()]
    if times:
        lines += ["", f"Answer time: median {percentile(times, 50)} ms, "
                      f"90th percentile {percentile(times, 90)} ms ({len(times)} calls)."]
    lines.append("")

    misses = sorted((r for r in phishing if r["full"] < SUSPICIOUS), key=lambda r: r["full"])
    alarms = sorted((r for r in legit if r["full"] >= SUSPICIOUS), key=lambda r: -r["full"])
    for title, items in (("Missed phishing", misses), ("False alarms", alarms)):
        lines += [f"### {title} ({len(items)})", ""]
        if items:
            lines += ["| Id | L1 | Rules | Model | Final | Findings |", "|---|---|---|---|---|---|"]
            lines += [f"| {r['id']} | {r['l1']} | {r['rules']} | {r['model'] if r['model'] is not None else '-'} "
                      f"| {r['full']} | {', '.join(r['reasons']) or '-'} |" for r in items[:20]]
        lines.append("")
    return lines


def redaction(lines, cases):
    removed = Counter()
    found = Counter()
    total = Counter()
    for case in cases:
        for item in case["found"]:
            total[item["tag"]] += 1
            removed[item["tag"]] += item["removed"]
            found[item["tag"]] += item["removed"] and item["tagged"]
    kept = [k for case in cases for k in case["kept"]]
    guard = [c for c in cases if c["guard"]]

    lines += ["## Personal details", "",
              f"{len(cases)} cases with {sum(total.values())} personal details. *Removed*: the value "
              "is gone from the text, so it cannot leak. *Right tag*: it was also replaced by a tag "
              "of its own type, not a more general one such as [NUMBER]. The detectors were "
              "improved after a first run on this same corpus, so the rates are optimistic for "
              "wordings it does not contain.", "",
              "| Type | Details | Removed | Right tag |", "|---|---|---|---|"]
    for tag, n in total.most_common():
        lines.append(f"| {tag} | {n} | {pct(removed[tag], n)} | {pct(found[tag], n)} |")
    all_total = sum(total.values())
    structured = sum(total[t] for t in STRUCTURED)
    structured_removed = sum(removed[t] for t in STRUCTURED)
    lines += [f"| **All** | {all_total} | {pct(sum(removed.values()), all_total)} "
              f"| {pct(sum(found.values()), all_total)} |", "",
              f"- Structured types ({', '.join(STRUCTURED)}) removed: "
              f"{pct(structured_removed, structured)}.",
              f"- Harmless parts that had to stay: {kept.count(True)} of {len(kept)} kept.",
              f"- The last check before sending rejected {len(guard)} of {len(cases)} cases"
              + (f": {', '.join(c['id'] for c in guard[:15])}." if guard else "."), ""]

    leaked = [(c["id"], i["tag"]) for c in cases for i in c["found"] if not i["removed"]]
    if leaked:
        lines += [f"Not removed ({len(leaked)}): "
                  + ", ".join(f"{i} ({t})" for i, t in leaked[:40]), ""]
    return lines


def main():
    lines = ["# Evaluation report", ""]
    predictions = OUT / "predictions.jsonl"
    if predictions.exists():
        detection(lines, read(predictions))
    cases = OUT / "redaction.jsonl"
    if cases.exists():
        redaction(lines, read(cases))
    REPORT.write_text("\n".join(lines), encoding="utf-8")
    print(f"wrote {REPORT}")


if __name__ == "__main__":
    main()
