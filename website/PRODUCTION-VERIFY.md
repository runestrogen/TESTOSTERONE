# TESTOSTERONE production verification

Use these checks after a website deploy. Do not print keys. Do not submit a Founders 50 registration as part of verification.

## Domain

- `https://testosteronecoin.shop` serves the new hashed JS and CSS.
- `https://www.testosteronecoin.shop` returns 301 to the apex and keeps path and query.
- `/robots.txt` is `text/plain` and disallows `/admin`.
- `/sitemap.xml` is XML.
- `/documents/TST-WHITEPAPER-v1.0.pdf` is `application/pdf`.
- `/favicon.svg` is the black-and-gold mark.
- `/og.png` is the social preview image.

SPA routes such as `/whitepaper` and `/founders-50` return the HTML shell. Confirm the bundle still contains `SOLANA WALLET ADDRESS` and `founders-50-register`, and does not contain `founders-50-admin`.

## Headers

CSP must pin `https://ykjbcprljdtbqzqlxppc.supabase.co` and must not allow `https://*.supabase.co`. `/admin` should send `X-Robots-Tag: noindex, nofollow`.

## Main-branch drift

A Wrangler deploy updates the live Worker. It does not update `origin/main`. Until `website/mission-public` is reviewed and merged, a later production build from `main` can replace this Worker with the older site.
