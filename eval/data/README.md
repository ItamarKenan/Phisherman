# Evaluation data

`written/` holds the messages the team wrote for the first evaluation runs, one JSON object per
line (see `tools/eval/run.ts` for the fields). Every line has `"source": "written"`.

- `messages-he.jsonl`, `messages-en.jsonl`: phishing and legitimate messages. Lines with
  `"set": "contacts"` test impersonation of the people in the contacts files.
- `contacts-he.json`, `contacts-en.json`: the people the test mailbox already writes with.

Real mail is never committed. Messages collected from the team and from public sets go next to
`written/` (that part of the folder is ignored by git), after they pass through the redaction
module and a manual review.

The personal-details corpus is in `tests/fixtures/redaction/corpus.jsonl`.
