# Outgoing traffic check

Run on 2026-12-30 with the built extension. Planted details: ID number, phone, card, IBAN, email address, verification code, user's name, address, customer number, link token.

| Check | Result | Detail |
|---|---|---|
| Reading the inbox list makes no request | pass | 0 requests outside the mail page |
| Opening a message contacts only Gemini and RDAP | pass | hosts: rdap.org, generativelanguage.googleapis.com |
| Gemini was asked once | pass | 1 requests |
| No personal detail in any request (address, headers or body) | pass | 10 details checked |
| RDAP requests carry only a domain name | pass | /domain/paypa1-support.com |
| No personal detail kept in extension storage | pass | local and session storage checked |
| In local-only mode Gemini is never asked | pass | 0 requests |
