# Evaluation report

## Detection

783 messages: 359 phishing and 424 legitimate. Hebrew 36 + 34, English 323 + 390. Sources: {'phishing_pot': 243, 'spamassassin_easy': 150, 'spamassassin_hard': 150, 'zenodo_validation': 100, 'written': 140}.

17.9% of the messages were written by the team, and the same team wrote the rules, so results on them are likely better than on real mail.

- phishing_pot: real phishing from 2026, but it also holds spam and scams that are not phishing in the narrow sense.
- spamassassin: real legitimate mail, but from 2002 and 2003. Mail today looks different, which may make it easier to tell apart from 2026 phishing.
- zenodo_validation: short texts with no sender, subject or real links, partly generated, so the rules have almost nothing to work with.

A message counts as flagged at a score of 40 or more (and, in the second table of each part, 70 or more).

### Layer 1 (list row only)

Threshold 40:

| Set | Messages | TP | FP | FN | TN | Recall | False alarms | Precision | F1 |
|---|---|---|---|---|---|---|---|---|---|
| All | 783 | 64 | 2 | 295 | 422 | 17.8% | 0.5% | 97.0% | 0.30 |
| he | 70 | 29 | 0 | 7 | 34 | 80.6% | 0.0% | 100.0% | 0.89 |
| en | 713 | 35 | 2 | 288 | 388 | 10.8% | 0.5% | 94.6% | 0.19 |
| Contacts | 20 | 12 | 0 | 0 | 8 | 100.0% | 0.0% | 100.0% | 1.00 |
| phishing_pot | 243 | 13 | 0 | 230 | 0 | 5.3% | - | 100.0% | 0.10 |
| spamassassin_easy | 150 | 0 | 0 | 0 | 150 | - | 0.0% | - | 0.00 |
| spamassassin_hard | 150 | 0 | 2 | 0 | 148 | - | 1.3% | 0.0% | 0.00 |
| written | 140 | 51 | 0 | 21 | 68 | 70.8% | 0.0% | 100.0% | 0.83 |
| zenodo_validation | 100 | 0 | 0 | 44 | 56 | 0.0% | 0.0% | - | 0.00 |

Threshold 70:

| Set | Messages | TP | FP | FN | TN | Recall | False alarms | Precision | F1 |
|---|---|---|---|---|---|---|---|---|---|
| All | 783 | 19 | 0 | 340 | 424 | 5.3% | 0.0% | 100.0% | 0.10 |
| he | 70 | 12 | 0 | 24 | 34 | 33.3% | 0.0% | 100.0% | 0.50 |
| en | 713 | 7 | 0 | 316 | 390 | 2.2% | 0.0% | 100.0% | 0.04 |
| Contacts | 20 | 0 | 0 | 12 | 8 | 0.0% | 0.0% | - | 0.00 |
| phishing_pot | 243 | 1 | 0 | 242 | 0 | 0.4% | - | 100.0% | 0.01 |
| spamassassin_easy | 150 | 0 | 0 | 0 | 150 | - | 0.0% | - | 0.00 |
| spamassassin_hard | 150 | 0 | 0 | 0 | 150 | - | 0.0% | - | 0.00 |
| written | 140 | 18 | 0 | 54 | 68 | 25.0% | 0.0% | 100.0% | 0.40 |
| zenodo_validation | 100 | 0 | 0 | 44 | 56 | 0.0% | 0.0% | - | 0.00 |

### Rules on the open message

Threshold 40:

| Set | Messages | TP | FP | FN | TN | Recall | False alarms | Precision | F1 |
|---|---|---|---|---|---|---|---|---|---|
| All | 783 | 107 | 20 | 252 | 404 | 29.8% | 4.7% | 84.3% | 0.44 |
| he | 70 | 30 | 0 | 6 | 34 | 83.3% | 0.0% | 100.0% | 0.91 |
| en | 713 | 77 | 20 | 246 | 370 | 23.8% | 5.1% | 79.4% | 0.37 |
| Contacts | 20 | 12 | 0 | 0 | 8 | 100.0% | 0.0% | 100.0% | 1.00 |
| phishing_pot | 243 | 52 | 0 | 191 | 0 | 21.4% | - | 100.0% | 0.35 |
| spamassassin_easy | 150 | 0 | 0 | 0 | 150 | - | 0.0% | - | 0.00 |
| spamassassin_hard | 150 | 0 | 20 | 0 | 130 | - | 13.3% | 0.0% | 0.00 |
| written | 140 | 55 | 0 | 17 | 68 | 76.4% | 0.0% | 100.0% | 0.87 |
| zenodo_validation | 100 | 0 | 0 | 44 | 56 | 0.0% | 0.0% | - | 0.00 |

Threshold 70:

| Set | Messages | TP | FP | FN | TN | Recall | False alarms | Precision | F1 |
|---|---|---|---|---|---|---|---|---|---|
| All | 783 | 25 | 0 | 334 | 424 | 7.0% | 0.0% | 100.0% | 0.13 |
| he | 70 | 14 | 0 | 22 | 34 | 38.9% | 0.0% | 100.0% | 0.56 |
| en | 713 | 11 | 0 | 312 | 390 | 3.4% | 0.0% | 100.0% | 0.07 |
| Contacts | 20 | 0 | 0 | 12 | 8 | 0.0% | 0.0% | - | 0.00 |
| phishing_pot | 243 | 4 | 0 | 239 | 0 | 1.6% | - | 100.0% | 0.03 |
| spamassassin_easy | 150 | 0 | 0 | 0 | 150 | - | 0.0% | - | 0.00 |
| spamassassin_hard | 150 | 0 | 0 | 0 | 150 | - | 0.0% | - | 0.00 |
| written | 140 | 21 | 0 | 51 | 68 | 29.2% | 0.0% | 100.0% | 0.45 |
| zenodo_validation | 100 | 0 | 0 | 44 | 56 | 0.0% | 0.0% | - | 0.00 |

### Model alone

Only the 0 messages the model answered.

Threshold 40:

| Set | Messages | TP | FP | FN | TN | Recall | False alarms | Precision | F1 |
|---|---|---|---|---|---|---|---|---|---|
| All | 0 | 0 | 0 | 0 | 0 | - | - | - | 0.00 |
| he | 0 | 0 | 0 | 0 | 0 | - | - | - | 0.00 |
| en | 0 | 0 | 0 | 0 | 0 | - | - | - | 0.00 |

Threshold 70:

| Set | Messages | TP | FP | FN | TN | Recall | False alarms | Precision | F1 |
|---|---|---|---|---|---|---|---|---|---|
| All | 0 | 0 | 0 | 0 | 0 | - | - | - | 0.00 |
| he | 0 | 0 | 0 | 0 | 0 | - | - | - | 0.00 |
| en | 0 | 0 | 0 | 0 | 0 | - | - | - | 0.00 |

### Rules and model (what the user sees)

Threshold 40:

| Set | Messages | TP | FP | FN | TN | Recall | False alarms | Precision | F1 |
|---|---|---|---|---|---|---|---|---|---|
| All | 783 | 107 | 20 | 252 | 404 | 29.8% | 4.7% | 84.3% | 0.44 |
| he | 70 | 30 | 0 | 6 | 34 | 83.3% | 0.0% | 100.0% | 0.91 |
| en | 713 | 77 | 20 | 246 | 370 | 23.8% | 5.1% | 79.4% | 0.37 |
| Contacts | 20 | 12 | 0 | 0 | 8 | 100.0% | 0.0% | 100.0% | 1.00 |
| phishing_pot | 243 | 52 | 0 | 191 | 0 | 21.4% | - | 100.0% | 0.35 |
| spamassassin_easy | 150 | 0 | 0 | 0 | 150 | - | 0.0% | - | 0.00 |
| spamassassin_hard | 150 | 0 | 20 | 0 | 130 | - | 13.3% | 0.0% | 0.00 |
| written | 140 | 55 | 0 | 17 | 68 | 76.4% | 0.0% | 100.0% | 0.87 |
| zenodo_validation | 100 | 0 | 0 | 44 | 56 | 0.0% | 0.0% | - | 0.00 |

Threshold 70:

| Set | Messages | TP | FP | FN | TN | Recall | False alarms | Precision | F1 |
|---|---|---|---|---|---|---|---|---|---|
| All | 783 | 25 | 0 | 334 | 424 | 7.0% | 0.0% | 100.0% | 0.13 |
| he | 70 | 14 | 0 | 22 | 34 | 38.9% | 0.0% | 100.0% | 0.56 |
| en | 713 | 11 | 0 | 312 | 390 | 3.4% | 0.0% | 100.0% | 0.07 |
| Contacts | 20 | 0 | 0 | 12 | 8 | 0.0% | 0.0% | - | 0.00 |
| phishing_pot | 243 | 4 | 0 | 239 | 0 | 1.6% | - | 100.0% | 0.03 |
| spamassassin_easy | 150 | 0 | 0 | 0 | 150 | - | 0.0% | - | 0.00 |
| spamassassin_hard | 150 | 0 | 0 | 0 | 150 | - | 0.0% | - | 0.00 |
| written | 140 | 21 | 0 | 51 | 68 | 29.2% | 0.0% | 100.0% | 0.45 |
| zenodo_validation | 100 | 0 | 0 | 44 | 56 | 0.0% | 0.0% | - | 0.00 |

### Between the layers

- Layer 1 flagged 64 of 359 phishing messages before opening; the full check confirmed 64 of them.
- 43 phishing messages were caught only when opened.

### Model calls

| Status | Messages |
|---|---|
| skipped_local_only | 783 |

### Missed phishing (252)

| Id | L1 | Rules | Model | Final | Findings |
|---|---|---|---|---|---|
| phishing_pot-0001 | 0 | 0 | - | 0 | - |
| phishing_pot-0002 | 0 | 0 | - | 0 | - |
| phishing_pot-0003 | 0 | 0 | - | 0 | - |
| phishing_pot-0004 | 0 | 0 | - | 0 | - |
| phishing_pot-0005 | 0 | 0 | - | 0 | - |
| phishing_pot-0006 | 0 | 0 | - | 0 | - |
| phishing_pot-0007 | 0 | 0 | - | 0 | - |
| phishing_pot-0009 | 0 | 0 | - | 0 | - |
| phishing_pot-0011 | 0 | 0 | - | 0 | - |
| phishing_pot-0013 | 0 | 0 | - | 0 | - |
| phishing_pot-0015 | 0 | 0 | - | 0 | - |
| phishing_pot-0017 | 0 | 0 | - | 0 | - |
| phishing_pot-0018 | 0 | 0 | - | 0 | - |
| phishing_pot-0019 | 0 | 0 | - | 0 | - |
| phishing_pot-0024 | 0 | 0 | - | 0 | - |
| phishing_pot-0031 | 0 | 0 | - | 0 | - |
| phishing_pot-0037 | 0 | 0 | - | 0 | - |
| phishing_pot-0038 | 0 | 0 | - | 0 | - |
| phishing_pot-0039 | 0 | 0 | - | 0 | - |
| phishing_pot-0040 | 0 | 0 | - | 0 | - |

### False alarms (20)

| Id | L1 | Rules | Model | Final | Findings |
|---|---|---|---|---|---|
| spamassassin_hard-0017 | 12 | 57 | - | 57 | link-mismatch, random-address |
| spamassassin_hard-0033 | 12 | 57 | - | 57 | link-mismatch, random-address |
| spamassassin_hard-0037 | 12 | 57 | - | 57 | link-mismatch, random-address |
| spamassassin_hard-0050 | 12 | 57 | - | 57 | link-mismatch, random-address |
| spamassassin_hard-0055 | 12 | 57 | - | 57 | link-mismatch, random-address |
| spamassassin_hard-0063 | 12 | 57 | - | 57 | link-mismatch, random-address |
| spamassassin_hard-0064 | 12 | 57 | - | 57 | link-mismatch, random-address |
| spamassassin_hard-0092 | 12 | 57 | - | 57 | link-mismatch, random-address |
| spamassassin_hard-0107 | 12 | 57 | - | 57 | link-mismatch, random-address |
| spamassassin_hard-0111 | 12 | 57 | - | 57 | link-mismatch, random-address |
| spamassassin_hard-0121 | 12 | 57 | - | 57 | link-mismatch, random-address |
| spamassassin_hard-0131 | 12 | 57 | - | 57 | link-mismatch, random-address |
| spamassassin_hard-0135 | 12 | 57 | - | 57 | link-mismatch, random-address |
| spamassassin_hard-0005 | 0 | 50 | - | 50 | link-lookalike |
| spamassassin_hard-0008 | 0 | 45 | - | 45 | link-mismatch |
| spamassassin_hard-0010 | 0 | 45 | - | 45 | link-mismatch |
| spamassassin_hard-0023 | 45 | 45 | - | 45 | brand-name |
| spamassassin_hard-0067 | 0 | 45 | - | 45 | link-mismatch |
| spamassassin_hard-0091 | 45 | 45 | - | 45 | brand-name |
| spamassassin_hard-0139 | 0 | 45 | - | 45 | link-mismatch |

## Personal details

369 cases with 342 personal details. *Removed*: the value is gone from the text, so it cannot leak. *Right tag*: it was also replaced by a tag of its own type, not a more general one such as [NUMBER]. The detectors were improved after a first run on this same corpus, so the rates are optimistic for wordings it does not contain.

| Type | Details | Removed | Right tag |
|---|---|---|---|
| PHONE | 60 | 100.0% | 91.7% |
| ID_NUMBER | 49 | 100.0% | 91.8% |
| BANK_ACCOUNT | 39 | 100.0% | 100.0% |
| EMAIL | 34 | 100.0% | 100.0% |
| CODE | 32 | 100.0% | 100.0% |
| CARD | 26 | 100.0% | 100.0% |
| RECIPIENT_NAME | 25 | 100.0% | 100.0% |
| NUMBER | 23 | 100.0% | 100.0% |
| ADDRESS | 21 | 90.5% | 90.5% |
| NAME | 14 | 100.0% | 100.0% |
| DATE_OF_BIRTH | 12 | 100.0% | 91.7% |
| CARD_LAST4 | 7 | 100.0% | 100.0% |
| **All** | 342 | 99.4% | 96.5% |

- Structured types (ID_NUMBER, CARD, BANK_ACCOUNT, EMAIL, PHONE) removed: 100.0%.
- Harmless parts that had to stay: 115 of 116 kept.
- The last check before sending rejected 0 of 369 cases.

Not removed (2): address-he-005 (ADDRESS), address-en-008 (ADDRESS)
