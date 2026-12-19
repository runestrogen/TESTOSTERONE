export const glossary = {
    blockchain: {
        title: "Blockchain",
        short: "A shared digital record of transactions.",
        detail:
        "A blockchain is a database maintained by a network of computers. Transactions are recorded in blocks and linked together, making the record difficult to alter.",
        example:
        "Ethereum is a blockchain that records transactions and runs smart contracts."
    },

    token: {
        title: "Token",
        short: "A digital asset issued on a blockchain.",
        detail:
        "A token represents a digital asset or unit of value. Its purpose depends on the project that created it.",
        example:
        "TST is a token issued through a smart contract."
    },
    ethereum: {
        title: "Ethereum",
        short: "A blockchain that supports smart contracts.",
        detail:
        "Ethereum is a decentralized blockchain network where users can transfer assets and interact with applications.",
        example:
        "The Ethereum version of TST is designed to use this network."
    },

    "erc-20": {
        title: "ERC-20",
        short: "A standard for tokens on Ethereum.",
        detail:
        "ERC-20 defines common rules that Ethereum tokens follow, allowing compatible wallets and applications to interact with them.",
        example:
        "The TST Solidity contract uses OpenZeppelin's ERC-20 implementation."
    },
    "smart-contract": {
        title: "Smart Contract",
        short: "A program that runs on a blockchain.",
        detail:
        "A smart contract is code deployed to a blockchain. It can automatically enforce rules and process transactions.",
        example:
        "The TST contract defines its name, symbol, and initial token supply."
    },

    wallet: {
        title: "Wallet",
        short: "A tool for managing your crypto assets.",
        detail:
        "A crypto wallet manages the keys used to access blockchain accounts. Your public address can be shared, but your private key must remain secret.",
        example:
        "You use a wallet to receive, store, and send TST."
    },
    dex: {
        title: "DEX",
        short: "A decentralized exchange.",
        detail:
        "A DEX allows people to trade cryptocurrencies directly through blockchain-based systems without relying on a traditional centralized exchange.",
        example:
        "Users could trade TST on a decentralized exchange after its launch."
    },

    liquidity: {
        title: "Liquidity",
        short: "How easily an asset can be bought or sold.",
        detail:
        "Liquidity describes how much buying and selling a market can handle without dramatically changing the price. Higher liquidity generally makes trading easier.",
        example:
        "A TST pool with more available ETH can generally handle larger trades with less price impact."
    },
    "liquidity-pool": {
        title: "Liquidity Pool",
        short: "A collection of crypto assets used for trading.",
        detail:
        "A liquidity pool holds two or more cryptocurrencies in a smart contract. Traders use these assets to swap between tokens.",
        example:
        "A TST/ETH pool would contain both TST and ETH."
    },

    slippage: {
        title: "Slippage",
        short: "The difference between an expected and actual trade price.",
        detail:
        "Slippage happens when the price changes between submitting a trade and its execution. It can be especially noticeable in pools with low liquidity.",
        example:
        "You expect to receive 1,000 TST but receive slightly fewer because the pool price changes."
    },
    "market-capitalization": {
        title: "Market Capitalization",
        short: "Token price multiplied by circulating supply.",
        detail:
        "Market capitalization estimates the total market value of a token's circulating supply. It does not represent how much money is actually held in its liquidity pool.",
        example:
        "10 million circulating tokens at $0.01 each gives a market capitalization of $100,000."
    },

    "fully-diluted-valuation": {
        title: "Fully Diluted Valuation (FDV)",
        short: "The token price multiplied by its total supply.",
        detail:
        "FDV estimates what the entire token supply would be worth at the current price. It is not the same as liquidity or actual money invested.",
        example:
        "100 million TST at an illustrative price of $0.01 gives an FDV of $1 million."
    },
    "total-supply": {
        title: "Total Supply",
        short: "The number of tokens that currently exist.",
        detail:
        "Total supply counts tokens that have been created and not permanently removed through burning.",
        example:
        "The current Ethereum TST contract is designed to create 100 million tokens at deployment."
    },

    "circulating-supply": {
        title: "Circulating Supply",
        short: "Tokens considered available in the market.",
        detail:
        "Circulating supply generally excludes tokens that are locked, reserved, or otherwise unavailable to the public.",
        example:
        "Tokens reserved for a future giveaway may exist without being considered circulating."
    },

    "max-supply": {
        title: "Maximum Supply",
        short: "The maximum number of tokens that can ever exist.",
        detail:
        "Maximum supply is the upper limit imposed by a token's rules. It should not be confused with the initial supply.",
        example:
        "The current TST contract has no public mint function and creates its initial supply once."
    },
    vesting: {
        title: "Vesting",
        short: "Releasing tokens over a period of time.",
        detail:
        "Vesting is a distribution arrangement where tokens become available according to a predetermined schedule rather than all at once.",
        example:
        "A giveaway might release 1,000 TST per month to each eligible participant."
    },

    "gas-fees": {
        title: "Gas Fees",
        short: "Fees paid to process blockchain transactions.",
        detail:
        "Gas fees compensate the network for processing transactions and executing smart contracts. On Ethereum, these fees are generally paid in ETH.",
        example:
        "Sending TST on Ethereum requires paying an ETH gas fee."
    },

    holder: {
        title: "Token Holder",
        short: "A wallet address that owns tokens.",
        detail:
        "A holder is an address with a token balance. One person may control several addresses, so holder counts do not necessarily represent individual people.",
        example:
        "A blockchain explorer showing 500 holders does not necessarily mean 500 different people own TST."
    },

    "transaction-hash": {
        title: "Transaction Hash",
        short: "A unique identifier for a blockchain transaction.",
        detail:
        "A transaction hash is generated when a transaction is submitted. It can be used to look up the transaction's details and status on a blockchain explorer.",
        example:
        "You can share a transaction hash to demonstrate that a token transfer occurred."
    },

    burn: {
        title: "Token Burn",
        short: "Permanently removing tokens from circulation.",
        detail:
        "Burning tokens removes them from usable supply, usually by sending them to an address from which they cannot be spent. Whether this is possible depends on the token's contract.",
        example:
        "TST's launch plan sends Uniswap liquidity-provider tokens to a dead address. That does not burn the TST sitting in the pool."
    },
    minting: {
        title: "Minting",
        short: "Creating new tokens.",
        detail:
        "Minting is the process of creating new tokens and adding them to an account. Whether additional tokens can be created depends on the smart contract.",
        example:
        "The Ethereum TST contract mints its initial 100 million tokens during deployment."
    },

    "price-impact": {
        title: "Price Impact",
        short: "How much a trade changes the market price.",
        detail:
        "Price impact occurs when a trade changes the balance of assets in a liquidity pool. Larger trades relative to the pool usually have greater price impact.",
        example:
        "A large TST purchase from a small liquidity pool can increase its quoted price significantly."
    },

    "slippage-tolerance": {
        title: "Slippage Tolerance",
        short: "The maximum price difference you're willing to accept.",
        detail:
        "Slippage tolerance is a setting that determines how much the final trade price can differ from the expected price before a transaction is rejected.",
        example:
        "A 1% tolerance means the trade can execute within the permitted 1% difference."
    },

    "liquidity-provider": {
        title: "Liquidity Provider",
        short: "Someone who deposits assets into a liquidity pool.",
        detail:
        "Liquidity providers supply tokens to a trading pool so other people can swap between assets. They may receive a share of trading fees, but can also face risks such as impermanent loss.",
        example:
        "Someone depositing TST and ETH into a TST/ETH pool may earn a portion of its trading fees."
    },

    "impermanent-loss": {
        title: "Impermanent Loss",
        short: "A potential loss experienced by liquidity providers.",
        detail:
        "Impermanent loss happens when the relative prices of assets in a liquidity pool change. The value of the deposited assets can become lower than simply holding those assets separately.",
        example:
        "If TST's price changes significantly compared with ETH, a liquidity provider may end up with a less valuable combination of assets."
    },
    "token-allocation": {
        title: "Token Allocation",
        short: "How a token's supply is divided.",
        detail:
        "Token allocation describes how tokens are designated for different purposes, such as community distributions, liquidity, development, and reserves.",
        example:
        "A project might reserve some TST for community rewards and some for liquidity."
    },

    "vesting-schedule": {
        title: "Vesting Schedule",
        short: "The timeline for releasing vested tokens.",
        detail:
        "A vesting schedule specifies when and how much of an allocation becomes available.",
        example:
        "A 10-month schedule might release an equal portion every month."
    },

    "private-key": {
        title: "Private Key",
        short: "A secret key that controls access to a wallet.",
        detail:
        "A private key authorizes transactions from an account. Anyone who obtains it may be able to control the assets associated with that account. Never share it.",
        example:
        "TST support will never need your private key."
    },

    "blockchain-explorer": {
        title: "Blockchain Explorer",
        short: "A website for viewing blockchain activity.",
        detail:
        "A blockchain explorer lets users inspect transactions, wallet balances, token contracts, and other publicly available blockchain information.",
        example:
        "Etherscan is an explorer for the Ethereum network."
    },

    "token-contract": {
        title: "Token Contract",
        short: "The smart contract that defines a token's behaviour.",
        detail:
        "A token contract contains the rules for balances, transfers, supply, and any additional token functionality.",
        example:
        "The TST Ethereum contract defines its name, symbol, decimals, and initial mint."
    },

    uniswap: {
        title: "Uniswap",
        short: "A decentralized exchange on Ethereum.",
        detail:
        "Uniswap lets people swap tokens through liquidity pools. TST's planned launch venue is a Uniswap v2 pool, with the initial liquidity-provider tokens sent to the burn address.",
        example:
        "A TST/ETH pool on Uniswap v2 would let a wallet swap ETH for TST."
    },

    mainnet: {
        title: "Mainnet",
        short: "The live Ethereum network.",
        detail:
        "Mainnet is where real transfers are recorded. A test network is for rehearsal and does not move the live token.",
        example:
        "TST's public launch is planned for Ethereum mainnet in January 2027."
    },

    testnet: {
        title: "Testnet",
        short: "A practice copy of a blockchain.",
        detail:
        "A testnet lets a project rehearse deployment and transactions before mainnet. Sepolia is an Ethereum testnet. A testnet rehearsal is not a launch.",
        example:
        "Deploying TST on Sepolia would be practice, not the January 2027 launch."
    },

    "eip-55": {
        title: "EIP-55",
        short: "The checksum form of an Ethereum address.",
        detail:
        "An Ethereum address is 0x followed by 40 hex characters. All-lowercase and all-uppercase forms are accepted. Mixed case must match the EIP-55 checksum, which makes a mistyped character easier to catch.",
        example:
        "A Founders 50 entry has to be an Ethereum address. A Solana address is rejected."
    },
} as const;

export type CryptoTermKey = keyof typeof glossary;
