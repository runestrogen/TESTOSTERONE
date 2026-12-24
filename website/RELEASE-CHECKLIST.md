# TESTOSTERONE website release checklist

This checklist covers the public website only. It does not authorize contract deployment, token distribution, migrations, or Edge Function changes.

## Include

- Public pages, whitepaper files, robots.txt, sitemap.xml, `/og.png`, and pinned CSP
- Live Solana Founders 50 registration form
- Existing browser admin path that production already uses

## Exclude

- Ethereum registration cutover from `website/security-community`
- PR #4 merge
- Founders 50 admin Edge Function
- Unapplied admin or Ethereum migrations
- Contract, liquidity, or wallet changes

## Gates

- `npm run test:public`, `tsc -b`, and `npm run build` pass
- Bundle still contains `founders-50-register` and `SOLANA WALLET ADDRESS`
- Bundle does not contain `founders-50-admin` or a service-role secret
- Build used the three public `VITE_` names without printing their values
- `wrangler deploy --keep-vars` targets Worker `testosteronecoin` and does not declare domains
- After deploy, verify `https://testosteronecoin.shop`, the new asset hash, whitepaper PDF, robots.txt, sitemap.xml, and CSP

## Remaining production limits

- Live admin still writes `giveaway_entries` from the browser
- Live registration remains Solana-shaped until a separately approved backend cutover
- SPA fallback means HTTP 200 is not proof of a distinct page
