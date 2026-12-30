"""Converts public mail sets to the evaluation format (one JSON object per line).

    python3 -I eval/prepare_dataset.py eml <folder> --label phishing --source phishing_pot
    python3 -I eval/prepare_dataset.py csv <file.csv> --source zenodo_validation

The output goes to eval/data/public/<source>.jsonl, which git ignores. The downloaded mail is
only read as text: attachments are listed by name and never opened or saved.
"""

import argparse
import csv
import email
import hashlib
import json
import re
from email import policy
from email.utils import parseaddr
from html.parser import HTMLParser
from pathlib import Path

OUT = Path("eval/data/public")
MAX_BODY = 20000
MAX_HIDDEN = 2000
BLOCKS = {"p", "div", "br", "tr", "li", "table", "blockquote", "h1", "h2", "h3", "h4"}
HIDDEN_STYLE = re.compile(
    r"display\s*:\s*none|visibility\s*:\s*hidden|font-size\s*:\s*[01](?:px|pt)?\s*(?:;|$)|opacity\s*:\s*0(?:\.0*)?\s*(?:;|$)",
    re.I)
URL = re.compile(r"\bhttps?://[^\s<>\"')\]]+", re.I)


class HtmlText(HTMLParser):
    """Visible text, hidden text and links of an HTML body, from inline styles only."""

    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.visible = []
        self.hidden = []
        self.links = []
        self.stack = []  # for each open tag: is it hidden
        self.skip = 0  # inside <style> or <script>
        self.link = None

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        if tag in ("style", "script"):
            self.skip += 1
            return
        if tag in BLOCKS:
            self.visible.append("\n")
        if tag in ("br", "img", "meta", "hr", "input"):
            return
        hidden = bool(self.stack and self.stack[-1]) or bool(HIDDEN_STYLE.search(attrs.get("style") or ""))
        self.stack.append(hidden)
        if tag == "a" and (attrs.get("href") or "").lower().startswith(("http://", "https://")):
            self.link = {"text": "", "href": attrs["href"].strip()[:2000]}

    def handle_endtag(self, tag):
        if tag in ("style", "script"):
            self.skip = max(0, self.skip - 1)
            return
        if tag == "a" and self.link:
            self.link["text"] = re.sub(r"\s+", " ", self.link["text"]).strip()[:500]
            self.links.append(self.link)
            self.link = None
        if self.stack and tag not in ("br", "img", "meta", "hr", "input"):
            self.stack.pop()
        if tag in BLOCKS:
            self.visible.append("\n")

    def handle_data(self, data):
        if self.skip:
            return
        if self.stack and self.stack[-1]:
            self.hidden.append(data)
        else:
            self.visible.append(data)
        if self.link is not None:
            self.link["text"] += data


def tidy(text):
    lines = (re.sub(r"[ \t\u00a0]+", " ", line).strip() for line in text.split("\n"))
    return "\n".join(line for line in lines if line)


def part_text(part):
    try:
        return part.get_content()
    except Exception:
        payload = part.get_payload(decode=True) or b""
        return payload.decode("utf-8", errors="replace")


def read_eml(path):
    with open(path, "rb") as f:
        message = email.message_from_binary_file(f, policy=policy.default)

    html = plain = None
    attachments = []
    for part in message.walk():
        if part.is_multipart():
            continue
        name = part.get_filename()
        if name or part.get_content_disposition() == "attachment":
            attachments.append({"fileName": (name or "unnamed")[:300]})
        elif part.get_content_type() == "text/html" and html is None:
            html = part_text(part)
        elif part.get_content_type() == "text/plain" and plain is None:
            plain = part_text(part)

    if html:
        parser = HtmlText()
        parser.feed(html)
        body, hidden, links = tidy("".join(parser.visible)), tidy(" ".join(parser.hidden)), parser.links
    else:
        body, hidden = tidy(plain or ""), ""
        links = [{"text": url, "href": url} for url in URL.findall(body)]

    name, address = parseaddr(str(message.get("From", "")))
    return {
        "sender": {"displayName": name.strip()[:300], "address": address.strip().lower()[:320]},
        "subject": re.sub(r"\s+", " ", str(message.get("Subject", ""))).strip()[:1000],
        "bodyText": body[:MAX_BODY],
        "hiddenSegments": [hidden[:MAX_HIDDEN]] if hidden else [],
        "links": links[:200],
        "attachments": attachments[:20],
    }


def language(sample):
    text = sample["subject"] + sample["bodyText"]
    return "he" if re.search(r"[\u05d0-\u05ea]", text) else "en"


# A fixed part of each set is kept for tuning (dev); the rest is only measured (test).
def split(sample):
    digest = hashlib.sha256((sample["subject"] + sample["bodyText"]).encode()).digest()
    return "dev" if digest[0] < 0.4 * 256 else "test"


def finish(samples, source):
    seen = set()
    lines = []
    for sample in samples:
        key = (sample["subject"], sample["bodyText"])
        if key in seen or len(sample["bodyText"]) < 20:
            continue
        seen.add(key)
        sample.update({"id": f"{source}-{len(lines) + 1:04d}", "lang": language(sample),
                       "set": "public", "source": source, "split": split(sample)})
        lines.append(json.dumps(sample, ensure_ascii=False))
    OUT.mkdir(parents=True, exist_ok=True)
    out = OUT / f"{source}.jsonl"
    out.write_text("\n".join(lines) + "\n", encoding="utf-8")
    print(f"{out}: {len(lines)} messages")


def main():
    args = argparse.ArgumentParser()
    args.add_argument("kind", choices=["eml", "csv"])
    args.add_argument("path")
    args.add_argument("--source", required=True)
    args.add_argument("--label", choices=["phishing", "legit"])
    args.add_argument("--limit", type=int, default=0, help="take every n-th file to get about this many")
    a = args.parse_args()

    samples = []
    if a.kind == "eml":
        files = sorted(p for p in Path(a.path).iterdir() if p.is_file() and not p.name.startswith(("cmds", "list")))
        if a.limit and len(files) > a.limit:
            files = files[::len(files) // a.limit][:a.limit]
        for path in files:
            sample = read_eml(path)
            sample["label"] = a.label
            samples.append(sample)
    else:
        with open(a.path, encoding="utf-8") as f:
            rows = list(csv.DictReader(f))
        if a.limit and len(rows) > a.limit:
            rows = rows[::len(rows) // a.limit][:a.limit]
        for row in rows:
            text = tidy(row["Email Text"])
            samples.append({
                "label": "phishing" if row["Email Type"].startswith("Phishing") else "legit",
                "sender": {"displayName": "", "address": ""},
                "subject": "",
                "bodyText": text[:MAX_BODY],
                "hiddenSegments": [],
                "links": [{"text": url, "href": url} for url in URL.findall(text)][:200],
                "attachments": [],
            })
    finish(samples, a.source)


if __name__ == "__main__":
    main()
