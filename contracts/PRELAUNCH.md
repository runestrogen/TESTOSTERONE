# TST pre-launch notes

This file records the contract that is in the repository and the launch sequence that has not been run. Nothing here was deployed. No address below is a project wallet. The dead address is Ethereum's burn address, named in Whitepaper v1.0 as the planned destination for liquidity-provider tokens.

## What the token source does

`contracts/src/TST.sol` is an OpenZeppelin ERC-20 named TESTOSTERONE, symbol TST. `TOTAL_SUPPLY` is 100,000,000 tokens with 18 decimals. The constructor calls `_mint` once for the deployer. OpenZeppelin's `_mint` is internal, and this contract does not expose another mint. The file does not import Ownable. It has no tax, pause, freeze, or blacklist function.

That matches the whitepaper's intended token rules. It is source in a repository, not a deployed contract. No official address exists. `contracts/src/AlphaFund.sol` is a different contract with an administrator. It is not the TST token and it is not part of the launch plan in the whitepaper.

The claim path for Founders 50 is not in `TST.sol`. Whitepaper v1.0 says the exact claim mechanism, whether a vesting contract or a verified monthly distribution, will be published before January 2027. This repository does not invent that contract.

## Tests already run

`forge test --match-contract TSTTest` passed 9 tests on 18 December 2026, including three fuzz tests at 256 runs each: transfer conserves supply, transfer above balance reverts, and approve plus `transferFrom`. The full Foundry suite, including AlphaFund, was not run for this note. Slither and Aderyn were not installed, so static analysis was not run.

## Sepolia rehearsal, not started

When a rehearsal is approved, the sequence is:

1. Freeze the reviewed `TST.sol` commit.
2. Deploy that contract to Sepolia with a dedicated rehearsal key. Do not use a mainnet key.
3. Verify the source on the Sepolia explorer against that commit.
4. Create a Uniswap v2 TST/ETH pool on Sepolia and record the pool address.
5. Send 100 percent of the initial liquidity-provider tokens to `0x000000000000000000000000000000000000dEaD`.
6. Record the burn transaction. Confirm the TST balance remains in the pool and that the burned asset is the LP token.
7. Publish the rehearsal addresses only after they exist. Do not treat Sepolia as the January 2027 launch.

No step above has been executed.

## Mainnet, audit, and alerts

Mainnet deployment is planned for January 2027 and is not authorized by this file. After a Sepolia rehearsal, the whitepaper's sequence is an independent audit, fixes, a published report, and the audited commit hash. No auditor is engaged and no report exists.

Wallet alerts stay off until four real addresses exist: Project Development, Community Treasury, Founders 50 distribution, and the Uniswap v2 pool. The alert design is a watcher on those addresses that reports outbound transactions. It is not configured, and this file does not name a vendor or invent the addresses.
