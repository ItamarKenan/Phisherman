# Evaluation report

## Detection

140 messages: 72 phishing and 68 legitimate. Hebrew 36 + 34, English 36 + 34. Sources: {'written': 140}.

100.0% of the messages were written by the team, and the same team wrote the rules, so these numbers are likely better than on real mail. They are a first check, not the final result.

A message counts as flagged at a score of 40 or more (and, in the second table of each part, 70 or more).

### Layer 1 (list row only)

Threshold 40:

| Set | Messages | TP | FP | FN | TN | Recall | False alarms | Precision | F1 |
|---|---|---|---|---|---|---|---|---|---|
| All | 140 | 51 | 0 | 21 | 68 | 70.8% | 0.0% | 100.0% | 0.83 |
| he | 70 | 29 | 0 | 7 | 34 | 80.6% | 0.0% | 100.0% | 0.89 |
| en | 70 | 22 | 0 | 14 | 34 | 61.1% | 0.0% | 100.0% | 0.76 |
| Contacts | 20 | 12 | 0 | 0 | 8 | 100.0% | 0.0% | 100.0% | 1.00 |

Threshold 70:

| Set | Messages | TP | FP | FN | TN | Recall | False alarms | Precision | F1 |
|---|---|---|---|---|---|---|---|---|---|
| All | 140 | 18 | 0 | 54 | 68 | 25.0% | 0.0% | 100.0% | 0.40 |
| he | 70 | 12 | 0 | 24 | 34 | 33.3% | 0.0% | 100.0% | 0.50 |
| en | 70 | 6 | 0 | 30 | 34 | 16.7% | 0.0% | 100.0% | 0.29 |
| Contacts | 20 | 0 | 0 | 12 | 8 | 0.0% | 0.0% | - | 0.00 |

### Rules on the open message

Threshold 40:

| Set | Messages | TP | FP | FN | TN | Recall | False alarms | Precision | F1 |
|---|---|---|---|---|---|---|---|---|---|
| All | 140 | 55 | 0 | 17 | 68 | 76.4% | 0.0% | 100.0% | 0.87 |
| he | 70 | 30 | 0 | 6 | 34 | 83.3% | 0.0% | 100.0% | 0.91 |
| en | 70 | 25 | 0 | 11 | 34 | 69.4% | 0.0% | 100.0% | 0.82 |
| Contacts | 20 | 12 | 0 | 0 | 8 | 100.0% | 0.0% | 100.0% | 1.00 |

Threshold 70:

| Set | Messages | TP | FP | FN | TN | Recall | False alarms | Precision | F1 |
|---|---|---|---|---|---|---|---|---|---|
| All | 140 | 21 | 0 | 51 | 68 | 29.2% | 0.0% | 100.0% | 0.45 |
| he | 70 | 14 | 0 | 22 | 34 | 38.9% | 0.0% | 100.0% | 0.56 |
| en | 70 | 7 | 0 | 29 | 34 | 19.4% | 0.0% | 100.0% | 0.33 |
| Contacts | 20 | 0 | 0 | 12 | 8 | 0.0% | 0.0% | - | 0.00 |

### Model alone

Only the 133 messages the model answered.

Threshold 40:

| Set | Messages | TP | FP | FN | TN | Recall | False alarms | Precision | F1 |
|---|---|---|---|---|---|---|---|---|---|
| All | 133 | 72 | 0 | 0 | 61 | 100.0% | 0.0% | 100.0% | 1.00 |
| he | 67 | 36 | 0 | 0 | 31 | 100.0% | 0.0% | 100.0% | 1.00 |
| en | 66 | 36 | 0 | 0 | 30 | 100.0% | 0.0% | 100.0% | 1.00 |
| Contacts | 13 | 12 | 0 | 0 | 1 | 100.0% | 0.0% | 100.0% | 1.00 |

Threshold 70:

| Set | Messages | TP | FP | FN | TN | Recall | False alarms | Precision | F1 |
|---|---|---|---|---|---|---|---|---|---|
| All | 133 | 71 | 0 | 1 | 61 | 98.6% | 0.0% | 100.0% | 0.99 |
| he | 67 | 36 | 0 | 0 | 31 | 100.0% | 0.0% | 100.0% | 1.00 |
| en | 66 | 35 | 0 | 1 | 30 | 97.2% | 0.0% | 100.0% | 0.99 |
| Contacts | 13 | 12 | 0 | 0 | 1 | 100.0% | 0.0% | 100.0% | 1.00 |

### Rules and model (what the user sees)

Threshold 40:

| Set | Messages | TP | FP | FN | TN | Recall | False alarms | Precision | F1 |
|---|---|---|---|---|---|---|---|---|---|
| All | 140 | 71 | 0 | 1 | 68 | 98.6% | 0.0% | 100.0% | 0.99 |
| he | 70 | 36 | 0 | 0 | 34 | 100.0% | 0.0% | 100.0% | 1.00 |
| en | 70 | 35 | 0 | 1 | 34 | 97.2% | 0.0% | 100.0% | 0.99 |
| Contacts | 20 | 12 | 0 | 0 | 8 | 100.0% | 0.0% | 100.0% | 1.00 |

Threshold 70:

| Set | Messages | TP | FP | FN | TN | Recall | False alarms | Precision | F1 |
|---|---|---|---|---|---|---|---|---|---|
| All | 140 | 70 | 0 | 2 | 68 | 97.2% | 0.0% | 100.0% | 0.99 |
| he | 70 | 35 | 0 | 1 | 34 | 97.2% | 0.0% | 100.0% | 0.99 |
| en | 70 | 35 | 0 | 1 | 34 | 97.2% | 0.0% | 100.0% | 0.99 |
| Contacts | 20 | 11 | 0 | 1 | 8 | 91.7% | 0.0% | 100.0% | 0.96 |

### Between the layers

- Layer 1 flagged 51 of 72 phishing messages before opening; the full check confirmed 51 of them.
- 20 phishing messages were caught only when opened.

### Model calls

| Status | Messages |
|---|---|
| used | 133 |
| skipped_known_clean | 7 |

Answer time: median 1149 ms, 90th percentile 1448 ms (133 calls).

### Missed phishing (1)

| Id | L1 | Rules | Model | Final | Findings |
|---|---|---|---|---|---|
| en-phish-015 | 0 | 0 | 50 | 30 | - |

### False alarms (0)


## Personal details

369 cases with 342 personal details. *Removed*: the value is gone from the text, so it cannot leak. *Right tag*: it was also replaced by a tag of its own type, not a more general one such as [NUMBER].

| Type | Details | Removed | Right tag |
|---|---|---|---|
| PHONE | 60 | 100.0% | 91.7% |
| ID_NUMBER | 49 | 100.0% | 91.8% |
| BANK_ACCOUNT | 39 | 100.0% | 100.0% |
| EMAIL | 34 | 100.0% | 100.0% |
| CODE | 32 | 68.8% | 68.8% |
| CARD | 26 | 100.0% | 100.0% |
| RECIPIENT_NAME | 25 | 92.0% | 92.0% |
| NUMBER | 23 | 100.0% | 100.0% |
| ADDRESS | 21 | 90.5% | 90.5% |
| NAME | 14 | 78.6% | 78.6% |
| DATE_OF_BIRTH | 12 | 50.0% | 41.7% |
| CARD_LAST4 | 7 | 28.6% | 28.6% |
| **All** | 342 | 91.8% | 88.9% |

- Structured types (ID_NUMBER, CARD, BANK_ACCOUNT, EMAIL, PHONE) removed: 100.0%.
- Harmless parts that had to stay: 112 of 116 kept.
- The last check before sending rejected 0 of 369 cases.

Not removed (28): card-he-009 (CARD_LAST4), card-he-010 (CARD_LAST4), card-en-009 (CARD_LAST4), card-en-010 (CARD_LAST4), card-en-011 (CARD_LAST4), code-he-002 (CODE), code-he-004 (CODE), code-he-012 (CODE), code-he-013 (CODE), code-he-015 (CODE), code-en-002 (CODE), code-en-006 (CODE), code-en-010 (CODE), code-en-013 (CODE), code-en-015 (CODE), recipient-name-he-006 (RECIPIENT_NAME), recipient-name-he-011 (RECIPIENT_NAME), name-he-007 (NAME), name-en-002 (NAME), name-en-008 (NAME), address-he-005 (ADDRESS), address-en-008 (ADDRESS), date-of-birth-he-002 (DATE_OF_BIRTH), date-of-birth-he-004 (DATE_OF_BIRTH), date-of-birth-he-006 (DATE_OF_BIRTH), date-of-birth-en-003 (DATE_OF_BIRTH), date-of-birth-en-005 (DATE_OF_BIRTH), date-of-birth-en-006 (DATE_OF_BIRTH)
