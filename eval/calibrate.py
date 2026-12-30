"""Looks for the model weight and warning threshold that catch the most phishing on the dev split
while keeping false alarms at 5% or less, then measures that choice on the test split.

    npm run eval && python3 eval/calibrate.py

Writes eval/calibration.md. The chosen values are copied by hand into src/core/rules.ts
(MODEL_WEIGHT) and src/core/scan.ts (SUSPICIOUS_FROM).
"""

import json
from pathlib import Path

PREDICTIONS = Path("eval/out/predictions.jsonl")
OUT = Path("eval/calibration.md")
CURRENT = (0.6, 40)
MAX_FALSE_ALARMS = 0.05
WEIGHTS = [round(0.3 + 0.05 * i, 2) for i in range(9)]  # 0.3 to 0.7
THRESHOLDS = list(range(30, 61, 5))


# The same as finalScore in src/core/rules.ts, with the weight as a parameter.
def final(row, weight):
    if row["model"] is None:
        return row["rules"]
    floor = row["floor"]
    if row["model"] >= 80 and row["confidence"] == "high":
        floor = max(floor, 70)
    if row["injection"]:
        floor = max(floor, 40)
    blend = round((1 - weight) * row["ruleScore"] + weight * row["model"])
    return min(max(blend, floor), 100)


def measure(rows, weight, threshold):
    phishing = [r for r in rows if r["label"] == "phishing"]
    legit = [r for r in rows if r["label"] == "legit"]
    caught = sum(final(r, weight) >= threshold for r in phishing)
    alarms = sum(final(r, weight) >= threshold for r in legit)
    return caught / len(phishing), alarms / len(legit)


def line(name, rows, weight, threshold):
    recall, alarms = measure(rows, weight, threshold)
    return f"| {name} | {weight} | {threshold} | {100 * recall:.1f}% | {100 * alarms:.1f}% |"


def main():
    rows = [json.loads(l) for l in PREDICTIONS.open(encoding="utf-8") if l.strip()]
    rows = [r for r in rows if r["set"] != "bypass"]
    # The team's own messages are not a fair test, so they go with the tuning part.
    dev = [r for r in rows if r.get("split") == "dev" or r["source"] == "written"]
    test = [r for r in rows if r.get("split") == "test"]

    options = []
    for weight in WEIGHTS:
        for threshold in THRESHOLDS:
            recall, alarms = measure(dev, weight, threshold)
            if alarms <= MAX_FALSE_ALARMS:
                # Most phishing caught; then fewer false alarms; then closer to the current values.
                options.append((-recall, alarms, abs(weight - CURRENT[0]), weight, threshold))
    options.sort()
    best = (options[0][3], options[0][4]) if options else CURRENT

    lines = ["# Calibration", "",
             f"Dev split: {len(dev)} messages (the team's own and about 40% of the public ones). "
             f"Test split: {len(test)} public messages, used only to measure.", "",
             f"Searched model weights {WEIGHTS[0]} to {WEIGHTS[-1]} and warning thresholds "
             f"{THRESHOLDS[0]} to {THRESHOLDS[-1]}, keeping false alarms on dev at "
             f"{100 * MAX_FALSE_ALARMS:.0f}% or less.", "",
             "| Split | Model weight | Threshold | Phishing caught | False alarms |", "|---|---|---|---|---|",
             line("dev, current", dev, *CURRENT), line("dev, chosen", dev, *best),
             line("test, current", test, *CURRENT), line("test, chosen", test, *best), "",
             "Best five settings on dev:", "",
             "| Model weight | Threshold | Phishing caught | False alarms |", "|---|---|---|---|"]
    for _, _, _, weight, threshold in options[:5]:
        recall, alarms = measure(dev, weight, threshold)
        lines.append(f"| {weight} | {threshold} | {100 * recall:.1f}% | {100 * alarms:.1f}% |")
    OUT.write_text("\n".join(lines) + "\n", encoding="utf-8")
    print("\n".join(lines))


if __name__ == "__main__":
    main()
