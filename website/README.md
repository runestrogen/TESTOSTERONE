# TESTOSTERONE website

This is the public TESTOSTERONE site for `https://testosteronecoin.shop`.

- Name: TESTOSTERONE
- Token: TST
- Tagline: Strength Is Wealth
- Planned Ethereum launch: January 2027
- Official contract: not deployed

The live Founders 50 form still collects a public Solana wallet address. Do not replace this site with the Ethereum security-branch website until that backend cutover is approved and complete.

## Local commands

From `website/`:

```sh
npm install
npm run lint
npx tsc -b
npm run test:public
npm run build
npm run preview
```

Copy `.env.example` to `.env.local` and fill the public `VITE_` names. Do not print those values. Do not put server secrets in `VITE_` variables.

## Public files

- Whitepaper: `/documents/TST-WHITEPAPER-v1.0.pdf` and `.md`
- Social preview: `/og.png`
- Worker config: `wrangler.jsonc`

A production website deploy uses Wrangler against Worker `testosteronecoin` with `--keep-vars`. That deploy does not update `origin/main`. See `PUBLIC-SITE.md`, `RELEASE-CHECKLIST.md`, and `PRODUCTION-VERIFY.md`.

## Not authorized by this repository note

- Contract deployment
- Token distribution
- Liquidity
- Database migrations
- Edge Function changes
- Merging the security-branch Ethereum registration cutover
