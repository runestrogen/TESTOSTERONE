# TESTOSTERONE public site

This note covers the website in this worktree. It does not authorize contract deployment, token distribution, or production database changes.

## Identity

- Name: TESTOSTERONE
- Token: TST
- Tagline: Strength Is Wealth
- Planned Ethereum launch: January 2027
- Official contract: not deployed

## Live registration

The current production registration path still uses the Solana-shaped Founders 50 form and `founders-50-register` version 5. This website worktree keeps that form. Do not replace production with the Ethereum security-branch site until the backend cutover is complete.

## Allocation

Whitepaper v1.0 is the allocation record:

- 60,000,000 TST public distribution
- 20,000,000 TST liquidity
- 10,000,000 TST Project Development, including Founders 50
- 10,000,000 TST Community Treasury

## Checks

```sh
npm run test:public
npm run build
```

Also run `npm run lint` and `npx tsc -b`.

Social preview image: `/og.png`.

`public/icons.svg` is an unused Vite leftover and is not referenced by the public pages. It is left in place.

The HTML shell includes a noscript fallback that links the whitepaper PDF.
