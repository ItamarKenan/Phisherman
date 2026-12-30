# Evaluation data

`written/` holds the messages the team wrote for the first evaluation runs, one JSON object per
line (see `tools/eval/run.ts` for the fields). Every line has `"source": "written"`.

- `messages-he.jsonl`, `messages-en.jsonl`: phishing and legitimate messages. Lines with
  `"set": "contacts"` test impersonation of the people in the contacts files.
- `contacts-he.json`, `contacts-en.json`: the people the test mailbox already writes with.

Real mail is never committed. Messages collected from the team and from public sets go next to
`written/` (that part of the folder is ignored by git).

## Public sets

Downloaded on 30/12/2026 and converted with `eval/prepare_dataset.py` into `public/`. The
downloaded files themselves are kept outside the repository.

| Source                                                                          | What we took                                                                                                                                                  | License                                                                    |
| ------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------- |
| [Phishing Pot](https://github.com/rf-peixoto/phishing_pot) by rf-peixoto        | The 300 newest samples (sample-13871 to sample-14182), skipping files over 300 KB; 243 left after removing duplicates and empty messages. Labelled `phishing` | CC BY-NC 4.0                                                               |
| [SpamAssassin public corpus](https://spamassassin.apache.org/old/publiccorpus/) | 150 messages each from `20030228_easy_ham` and `20030228_hard_ham`. Labelled `legit`                                                                          | Offered for testing spam filters; must not be sent into a live mail system |
| [Phishing validation emails](https://zenodo.org/records/23947153) (Zenodo, v2)  | 100 of the 2,000 rows. Text only, no sender or subject                                                                                                        | CC BY 4.0                                                                  |

Each converted message has `"split": "dev"` (about 40%, used for tuning) or `"test"` (only
measured).

The personal-details corpus is in `tests/fixtures/redaction/corpus.jsonl`.
