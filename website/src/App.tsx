import CryptoTerm from "./components/CryptoTerm";
import { glossary } from "./data/glossary";
import { toChecksumAddress } from "./lib/ethereumAddress";
import { registerV5Payload } from "./lib/registerV5";
import RegistrationModeProvider from "./lib/RegistrationModeProvider";
import {
  useRegistrationMode,
  type RegistrationMode,
} from "./lib/registrationMode";
import GovernancePage from "./pages/GovernancePage";
import PrivacyPage from "./pages/PrivacyPage";
import WhitepaperPage from "./pages/WhitepaperPage";
import { useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { Link, Routes, Route, Navigate } from 'react-router-dom'
import { supabase, supabaseConfigError } from './lib/supabase'
import './App.css'

type VerificationStatus = 'pending' | 'verified' | 'rejected'

type PublicEntry = {
  participant_number: number
  wallet_display: string
  entry_status: 'pending' | 'eligible'
  x_liked_status: VerificationStatus
  x_followed_status: VerificationStatus
  x_reposted_status: VerificationStatus
  x_wallet_commented_status: VerificationStatus
  discord_joined_status: VerificationStatus
}

type AdminEntry = {
  id: string
  wallet_address: string
  social_handle: string | null
  status: 'pending' | 'eligible' | 'rejected'
  submitted_at: string
  notes: string | null
  submission_url: string | null
  x_liked_status: VerificationStatus
  x_followed_status: VerificationStatus
  x_reposted_status: VerificationStatus
  x_wallet_commented_status: VerificationStatus
  discord_joined_status: VerificationStatus
  wallet_correction_required?: boolean
}

const ADMIN_ERROR_TEXT: Record<string, string> = {
  forbidden: 'Access denied. This account cannot perform that action.',
  invalid: 'That submission could not be accepted. Check the fields and try again.',
  duplicate: 'This wallet address has already been registered.',
  not_found: 'That participant could not be found. Refresh and try again.',
  not_eligible: 'The four published requirements must be verified before an entry can be marked eligible.',
  wallet_correction: 'This registration needs an Ethereum address before it can be marked eligible. The existing registration was kept.',
  in_use: 'This participant could not be removed because a later record still refers to it.',
  mfa: 'An authenticator code is required before this action can run.',
  unavailable: 'The admin action could not be completed. Please try again.',
}

function safeSubmissionHref(value: string | null) {
  if (!value) return null

  try {
    const url = new URL(value)
    const host = url.hostname.toLowerCase()

    if (
      url.protocol !== 'https:' ||
      !['x.com', 'www.x.com', 'twitter.com', 'www.twitter.com'].includes(host)
    ) {
      return null
    }

    return url.toString()
  } catch {
    return null
  }
}

function publicErrorText(value: unknown, fallback: string) {
  if (typeof value !== 'string') return fallback

  const text = value.trim()

  if (
    text.length === 0 ||
    text.length > 180 ||
    /[{}<>]|postgres|syntax|relation|function|jwt|stack|pgrst|\bsql\b/i.test(text)
  ) {
    return fallback
  }

  return text
}

async function messageFromInvokeError(error: unknown, fallback: string) {
  if (
    error &&
    typeof error === 'object' &&
    'context' in error &&
    (error as { context?: unknown }).context instanceof Response
  ) {
    const body = await (error as { context: Response }).context
      .clone()
      .json()
      .catch(() => null)

    if (body && typeof body === 'object') {
      const record = body as { error?: unknown; code?: unknown }

      if (typeof record.code === 'string' && record.code in ADMIN_ERROR_TEXT) {
        return ADMIN_ERROR_TEXT[record.code]
      }

      if (typeof record.error === 'string') {
        return publicErrorText(record.error, fallback)
      }
    }
  }

  return fallback
}

async function invokeAdmin(body: Record<string, unknown>) {
  const { data, error } = await supabase.functions.invoke(
    'founders-50-admin',
    { body },
  )

  if (error) {
    return {
      ok: false as const,
      message: await messageFromInvokeError(
        error,
        ADMIN_ERROR_TEXT.unavailable,
      ),
    }
  }

  const result = data as { ok?: boolean; code?: string; entries?: AdminEntry[] } | null

  if (!result || result.ok !== true) {
    const code = result?.code ?? 'unavailable'
    return {
      ok: false as const,
      message: ADMIN_ERROR_TEXT[code] ?? ADMIN_ERROR_TEXT.unavailable,
    }
  }

  return {
    ok: true as const,
    entries: result.entries ?? [],
  }
}

declare global {
  interface Window {
    turnstile?: {
      render: (
        container: HTMLElement,
        options: {
          sitekey: string
          callback: (token: string) => void
          'expired-callback'?: () => void
          'error-callback'?: () => void
          theme?: 'dark' | 'light' | 'auto'
        }
      ) => string
      reset: (widgetId?: string) => void
      remove: (widgetId: string) => void
    }
  }
}

function TurnstileWidget({
  onToken,
  resetKey,
}: {
  onToken: (token: string) => void
  resetKey: number
}) {
  const containerRef = useRef<HTMLDivElement>(null)
  const widgetIdRef = useRef<string | null>(null)
  const onTokenRef = useRef(onToken)

  useEffect(() => {
    onTokenRef.current = onToken
  }, [onToken])

  useEffect(() => {
    const siteKey = import.meta.env.VITE_TURNSTILE_SITE_KEY

    if (!siteKey || !containerRef.current) return

      let cancelled = false

      const renderWidget = () => {
        if (
          cancelled ||
          !window.turnstile ||
          !containerRef.current ||
          widgetIdRef.current
        ) {
          return
        }

        widgetIdRef.current = window.turnstile.render(
          containerRef.current,
          {
            sitekey: siteKey,
            theme: 'dark',
            callback: (token) => onTokenRef.current(token),
                                                      'expired-callback': () => onTokenRef.current(''),
                                                      'error-callback': () => onTokenRef.current(''),
          }
        )
      }

      let script = document.querySelector<HTMLScriptElement>(
        'script[data-tst-turnstile]'
      )

      if (window.turnstile) {
        renderWidget()
      } else if (script) {
        script.addEventListener('load', renderWidget)
      } else {
        script = document.createElement('script')
        script.src =
        'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit'
  script.async = true
  script.defer = true
  script.dataset.tstTurnstile = 'true'
  script.addEventListener('load', renderWidget)
  document.head.appendChild(script)
      }

      return () => {
        cancelled = true
        script?.removeEventListener('load', renderWidget)

        if (widgetIdRef.current && window.turnstile) {
          window.turnstile.remove(widgetIdRef.current)
          widgetIdRef.current = null
        }
      }
  }, [])

  useEffect(() => {
    if (widgetIdRef.current && window.turnstile) {
      window.turnstile.reset(widgetIdRef.current)
    }
  }, [resetKey])

  if (!import.meta.env.VITE_TURNSTILE_SITE_KEY) {
    return <p>Security verification is not configured.</p>
  }

  return <div ref={containerRef} className="turnstile-container" />
}

function Navbar() {
  const [menuOpen, setMenuOpen] = useState(false)

  useEffect(() => {
    function closeOnDesktop(event: MediaQueryListEvent) {
      if (event.matches) setMenuOpen(false)
    }

    const desktop = window.matchMedia('(min-width: 1321px)')
    desktop.addEventListener('change', closeOnDesktop)

    return () => desktop.removeEventListener('change', closeOnDesktop)
  }, [])

  useEffect(() => {
    if (!menuOpen) return

    function closeOnEscape(event: KeyboardEvent) {
      if (event.key === 'Escape') setMenuOpen(false)
    }

    document.addEventListener('keydown', closeOnEscape)
    return () => document.removeEventListener('keydown', closeOnEscape)
  }, [menuOpen])

  function closeMenu() {
    setMenuOpen(false)
  }

  return (
    <nav className="navbar">
    <Link className="brand" to="/" onClick={closeMenu}>
    <span className="brand-mark">T</span>
    <span>TESTOSTERONE</span>
    </Link>

    <button
    type="button"
    className="nav-menu-button"
    aria-expanded={menuOpen}
    aria-controls="site-navigation"
    onClick={() => setMenuOpen((open) => !open)}
    >
    {menuOpen ? 'CLOSE' : 'MENU'}
    </button>

    <div
    id="site-navigation"
    className={menuOpen ? 'nav-links is-open' : 'nav-links'}
    >
    <Link to="/glossary" onClick={closeMenu}>GLOSSARY</Link>
    <Link to="/" onClick={closeMenu}>HOME</Link>
    <Link to="/tokenomics" onClick={closeMenu}>TOKENOMICS</Link>
    <Link to="/allocation" onClick={closeMenu}>ALLOCATION</Link>
    <Link to="/roadmap" onClick={closeMenu}>ROADMAP</Link>
    <Link to="/whitepaper" onClick={closeMenu}>WHITEPAPER</Link>
    <Link to="/community" onClick={closeMenu}>COMMUNITY</Link>
    <Link to="/governance" onClick={closeMenu}>GOVERNANCE</Link>
    <Link to="/terms" onClick={closeMenu}>TERMS</Link>
    <Link to="/tracker" onClick={closeMenu}>TRACKER</Link>
    </div>

    <Link className="nav-button" to="/founders-50" onClick={closeMenu}>
    FOUNDERS 50
    </Link>
    </nav>
  )
}

function Footer() {
  return (
    <footer className="footer" id="community">
    <span className="footer-brand">TESTOSTERONE</span>
    <p>STRENGTH IS WEALTH.</p>
    <p className="footer-links">
      <Link to="/terms">TERMS</Link>
      <Link to="/privacy">PRIVACY</Link>
      <Link to="/whitepaper">WHITEPAPER</Link>
    </p>
    <small>© 2026 NORTHSOL COLLECTIVE. ALL RIGHTS RESERVED.</small>
    </footer>
  )
}

function Layout({ children }: { children: ReactNode }) {
  return (
    <>
    <Navbar />
    {children}
    <Footer />
    </>
  )
}

function Home() {
  return (
    <Layout>
    <main>
    <section className="hero">
    <div className="hero-content">
    <p className="eyebrow">THE CURRENCY OF CONVICTION</p>

    <h1>
    STRENGTH
    <br />
    IS <span>WEALTH.</span>
    </h1>

    <p className="hero-description">
    A movement built on conviction, strength, and community.
    Welcome to TESTOSTERONE.
    </p>

    <div className="hero-actions">
    <Link className="gold-button" to="/tokenomics">
    EXPLORE TST
    </Link>

    <Link className="text-button" to="/whitepaper">
    READ THE WHITEPAPER
    </Link>
    </div>
    </div>

    <div className="hero-emblem">
    <div className="emblem-circle">
    <span>TST</span>
    </div>
    <p>STRENGTH IS WEALTH</p>
    </div>
    </section>

    <section className="about" id="about">
    <p className="eyebrow">01 — THE MOVEMENT</p>
    <h2>
    BUILT ON <span>CONVICTION.</span>
    </h2>
    <p>
    TESTOSTERONE (TST) is a community token from NORTHSOL COLLECTIVE,
    built around the motto Strength is Wealth. The planned network is
    Ethereum, the planned standard is ERC-20, and the planned public
    launch is January 2027. No official contract has been deployed.
    </p>
    </section>

    <section className="token" id="token">
    <p className="eyebrow">02 — THE TOKEN</p>
    <h2>
    MEET <span>TST.</span>
    </h2>

    <div className="token-stats">
    <div>
    <strong>100M</strong>
    <span>FIXED SUPPLY</span>
    </div>

    <div>
    <strong>ETH</strong>
    <span>BLOCKCHAIN</span>
    </div>

    <div>
    <strong>ERC-20</strong>
    <span>TOKEN STANDARD</span>
    </div>
    </div>

    <Link className="gold-button" to="/tokenomics">
    EXPLORE TOKENOMICS
    </Link>
    </section>
    </main>
    </Layout>
  )
}

function Tokenomics() {
  return (
    <Layout>
    <main className="subpage">
    <p className="eyebrow">THE ECONOMICS</p>
    <h1>
    TOKEN<span>OMICS.</span>
    </h1>

    <p>100,000,000 TST — fixed total supply.</p>

    <p>
    The approved split is 60,000,000 TST public distribution, 20,000,000 TST
    liquidity, 10,000,000 TST Project Development, and 10,000,000 TST Community
    Treasury. Founders 50 is 500,000 TST inside Project Development.
    </p>

    <p>
    The supply is fixed at 100,000,000 TST.{" "}
    <CryptoTerm term="minting" /> after deployment is disabled. The
    category split is recorded on the{" "}
    <Link className="inline-link" to="/allocation">allocation page</Link>
    {" "}and in the{" "}
    <Link className="inline-link" to="/whitepaper">whitepaper</Link>.
    </p>

    <p>
    TST is a <CryptoTerm term="token" /> planned for Ethereum{" "}
    <CryptoTerm term="mainnet" />. It follows the{" "}
    <CryptoTerm term="erc-20" /> standard, with 18 decimals. The source
    in this project mints the supply once and has no owner, tax, pause,
    freeze, or blacklist. That contract is not deployed, and no official
    address is published. The planned venue is <CryptoTerm term="uniswap" /> v2.
    </p>

    <div className="token-stats">
    <div>
    <strong>100M</strong>
    <span>TOTAL SUPPLY</span>
    </div>

    <div>
    <strong>ETH</strong>
    <span>BLOCKCHAIN</span>
    </div>

    <div>
    <strong>ERC-20</strong>
    <span>TOKEN STANDARD</span>
    </div>
    </div>
    </main>
    </Layout>
  )
}

function Allocation() {
  return (
    <Layout>
    <main className="subpage allocation-page">
    <p className="eyebrow">THE DISTRIBUTION</p>
    <h1>
    TOKEN <span>ALLOCATION.</span>
    </h1>

    <p>
    Whitepaper v1.0, published by NORTHSOL COLLECTIVE, fixes the{" "}
    <CryptoTerm term="total-supply" /> at 100,000,000 TST.{" "}
    <CryptoTerm term="minting" /> after deployment is disabled. There is
    no personal founder wallet. The four categories below are the record.
    </p>

    <div className="token-stats allocation-stats">
    <div>
    <strong>60M</strong>
    <span>PUBLIC DISTRIBUTION</span>
    </div>

    <div>
    <strong>20M</strong>
    <span>UNISWAP V2 LIQUIDITY</span>
    </div>

    <div>
    <strong>10M</strong>
    <span>PROJECT DEVELOPMENT</span>
    </div>

    <div>
    <strong>10M</strong>
    <span>COMMUNITY TREASURY</span>
    </div>
    </div>

    <p>
    Founders 50 is 500,000 TST inside the 10,000,000 Project Development
    allocation. It is not a fifth category.
    </p>

    <section>
    <h2>THE RECORD</h2>
    <div className="allocation-table-wrap">
    <table className="allocation-table">
    <caption>TST allocation from Whitepaper v1.0. Total 100,000,000.</caption>
    <thead>
    <tr>
    <th scope="col">Category</th>
    <th scope="col">Amount</th>
    <th scope="col">Share</th>
    <th scope="col">Rule</th>
    </tr>
    </thead>
    <tbody>
    <tr>
    <td>Public distribution</td>
    <td>60,000,000 TST</td>
    <td>60%</td>
    <td>Fair public launch on Ethereum mainnet</td>
    </tr>
    <tr>
    <td><CryptoTerm term="liquidity" /></td>
    <td>20,000,000 TST</td>
    <td>20%</td>
    <td>Uniswap v2 pool. The LP tokens, which are not TST, are planned to be burned. The TST stays in the pool.</td>
    </tr>
    <tr>
    <td>Project Development</td>
    <td>10,000,000 TST</td>
    <td>10%</td>
    <td>NORTHSOL COLLECTIVE, 24 months. Includes Founders 50</td>
    </tr>
    <tr>
    <td>Community Treasury</td>
    <td>10,000,000 TST</td>
    <td>10%</td>
    <td>2,000,000 TST per year spending cap</td>
    </tr>
    </tbody>
    </table>
    </div>
    </section>

    <section>
    <h2>FOUNDERS 50</h2>
    <p>
    Founders 50 is 500,000 TST inside the 10,000,000 Project Development
    allocation: 50 participants at 10,000 TST each. That leaves 9,500,000 TST
    for development. Each place vests at 1,000 TST per month for 10 months.
    Unclaimed tokens, including empty slots, return to the Community Treasury
    after a 12-month claim window. Registration uses {useRegistrationMode() === 'solana' ? 'a public Solana wallet address' : 'an Ethereum address'}.
    See the <Link className="inline-link" to="/founders-50">Founders 50 page</Link>.
    </p>
    <p>
    The {useRegistrationMode() === 'solana' ? 'participation checks' : 'four checks'} and the claim rules are on the{" "}
    <Link className="inline-link" to="/founders-50">Founders 50 page</Link>
    {" "}and in the{" "}
    <Link className="inline-link" to="/terms">terms</Link>.
    </p>
    </section>

    <section>
    <h2>CIRCULATING, RESERVED, AND CONDITIONAL</h2>
    <p>
    The four allocation rows are the only figures that add up to 100,000,000 TST.
    The labels below describe those rows. They are not a second allocation.
    This page does not publish a circulating-supply number, because no official
    contract, public distribution, or liquidity pool exists yet.
    </p>
    <ul className="allocation-list">
    <li>
    Public distribution is 60,000,000 TST, intended for the fair public launch.
    </li>
    <li>
    Liquidity is 20,000,000 TST for the Uniswap v2 pool. Those TST stay in the
    pool. The asset planned for the dead address is the Uniswap LP token, which
    is not TST. That burn has not happened.
    </li>
    <li>
    Project Development is 10,000,000 TST, reserved for NORTHSOL COLLECTIVE over
    24 months. Founders 50 is 500,000 TST inside this row.
    </li>
    <li>
    Founders 50 is conditional: 1,000 TST per month for 10 months, with a
    12-month claim window. Unclaimed tokens return to the Community Treasury.
    </li>
    <li>
    Community Treasury is 10,000,000 TST, reserved, with a spending cap of
    2,000,000 TST per year.
    </li>
    </ul>
    </section>

    <section>
    <h2>LIQUIDITY</h2>
    <p>
    The 20,000,000 TST liquidity allocation is planned for a{" "}
    <CryptoTerm term="uniswap" /> v2 pool on Ethereum{" "}
    <CryptoTerm term="mainnet" />. NORTHSOL COLLECTIVE intends to send 100%
    of the initial liquidity-provider tokens to
    0x000000000000000000000000000000000000dEaD. That sends the claim on the
    pool, not the TST itself. The burn has not happened. The ETH amount
    paired at launch will be published on launch day. There is no Etherscan
    link until the pool exists.
    </p>
    </section>

    <section>
    <h2>PUBLIC WALLETS</h2>
    <p>
    These labels are reserved. Addresses are published on launch day, with
    Etherscan links once the wallets exist. No address below is live.
    </p>
    <div className="allocation-table-wrap">
    <table className="allocation-table">
    <caption>Wallet directory. Addresses are not assigned yet.</caption>
    <thead>
    <tr>
    <th scope="col">Label</th>
    <th scope="col">Purpose</th>
    <th scope="col">Address</th>
    </tr>
    </thead>
    <tbody>
    <tr>
    <td>Project Development</td>
    <td>10,000,000 TST over 24 months, including Founders 50</td>
    <td>Published on launch day</td>
    </tr>
    <tr>
    <td>Community Treasury</td>
    <td>10,000,000 TST, 2,000,000 TST per year cap</td>
    <td>Published on launch day</td>
    </tr>
    <tr>
    <td>Founders 50 distribution</td>
    <td>Monthly claims for verified places</td>
    <td>Published on launch day</td>
    </tr>
    <tr>
    <td>Uniswap v2 pool</td>
    <td>The public TST/ETH pool</td>
    <td>Published on launch day</td>
    </tr>
    <tr>
    <td>LP burn</td>
    <td>Planned destination for the initial LP tokens</td>
    <td>0x000000000000000000000000000000000000dEaD</td>
    </tr>
    </tbody>
    </table>
    </div>
    <p>
    Transaction alerts for those wallets are planned and are not configured,
    because the wallets do not exist yet. The treasury tracker is on the{" "}
    <Link className="inline-link" to="/governance">governance page</Link>.
    </p>
    </section>

    <p>
    Earlier splits discussed before Whitepaper v1.0 are superseded by the
    table on this page. The full document is the{" "}
    <Link className="inline-link" to="/whitepaper">whitepaper</Link>.
    </p>
    </main>
    </Layout>
  )
}

function Roadmap() {
  return (
    <Layout>
    <main className="subpage">
    <p className="eyebrow">THE JOURNEY</p>
    <h1>
    THE <span>ROADMAP.</span>
    </h1>

    <div className="roadmap-list">
    <section>
    <h2>PHASE 1 — FOUNDATION. IN PROGRESS</h2>
    <p>
    NORTHSOL COLLECTIVE is publishing the Strength is Wealth identity,
    this website, @TST_COINS, the Discord, and Whitepaper v1.0.
    </p>
    </section>

    <section>
    <h2>PHASE 2 — PRE-LAUNCH. IN DEVELOPMENT</h2>
    <p>
    Before January 2027: the public wallet directory, Founders 50 on
    Ethereum, the read-only tracker, and the contract work. The token
    source is a fixed 100,000,000 TST <CryptoTerm term="erc-20" /> with
    18 decimals, one mint in the constructor, and no owner, tax, pause,
    or blacklist. It is not deployed. The Sepolia{" "}
    <CryptoTerm term="testnet" /> rehearsal, the independent audit, and
    wallet alerts are planned. No audit report is published.
    </p>
    </section>

    <section>
    <h2>PHASE 3 — LAUNCH. PLANNED, JANUARY 2027</h2>
    <p>
    Deploy on Ethereum <CryptoTerm term="mainnet" />, verify the source,
    open the <CryptoTerm term="uniswap" /> v2 pool with 20,000,000 TST,
    and send the initial liquidity-provider tokens to the dead address.
    None of that has happened. The official address will be published
    here and on @TST_COINS.
    </p>
    </section>

    <section>
    <h2>PHASE 4 — GOVERNANCE. PROPOSAL</h2>
    <p>
    The quarterly board, the one-month holding check, and the treasury
    tracker are post-launch proposals. The design is on the{" "}
    <Link className="inline-link" to="/governance">governance page</Link>.
    No election is open. Optional perks stay proposals until the community
    asks for them.
    </p>
    </section>
    </div>
    </main>
    </Layout>
  )
}

function Whitepaper() {
  return (
    <Layout>
    <main className="subpage whitepaper-page">
    <WhitepaperPage />
    </main>
    </Layout>
  )
}

function Privacy() {
  return (
    <Layout>
    <main className="subpage">
    <PrivacyPage />
    </main>
    </Layout>
  )
}

function Governance() {
  return (
    <Layout>
    <main className="subpage">
    <GovernancePage />
    </main>
    </Layout>
  )
}

function Glossary() {
  const [search, setSearch] = useState("");

  const terms = Object.entries(glossary).filter(([key, definition]) => {
    const query = search.toLowerCase();

    return (
      key.toLowerCase().includes(query) ||
      definition.title.toLowerCase().includes(query) ||
      definition.short.toLowerCase().includes(query) ||
      definition.detail.toLowerCase().includes(query)
    );
  });

  return (
    <Layout>
    <main className="subpage glossary-page">
    <p className="eyebrow">THE KNOWLEDGE BASE</p>

    <h1>
    THE <span>GLOSSARY.</span>
    </h1>

    <p>
    New to crypto? Explore our beginner-friendly explanations
    of blockchain, tokens, trading, and the TST ecosystem.
    </p>

    <input
    type="search"
    className="glossary-search"
    aria-label="Search crypto terms"
    placeholder="Search crypto terms..."
    value={search}
    onChange={(event) => setSearch(event.target.value)}
    />

    <div className="glossary-list">
    {terms.map(([key, definition]) => (
      <article className="glossary-entry" key={key}>
      <h2>{definition.title}</h2>
      <p>{definition.short}</p>
      <p>{definition.detail}</p>
      <p className="glossary-example">
      <strong>Example:</strong> {definition.example}
      </p>
      </article>
    ))}
    </div>

    {terms.length === 0 && (
      <p>No matching terms found.</p>
    )}

    </main>
    </Layout>
  );
}

function Terms() {
  return (
    <Layout>
    <main className="subpage terms-page">
    <p className="eyebrow">THE LEGAL FRAMEWORK</p>

    <h1>
    TERMS <span>& CONDITIONS.</span>
    </h1>

    <p>Last updated: December 17, 2026</p>

    <p>
    NORTHSOL COLLECTIVE publishes these terms for the TESTOSTERONE
    website and the Founders 50 campaign. They are not legal advice and
    they are not a promise of token value, listings, or returns.
    </p>

    <p>
    These Terms & Conditions govern access to the TESTOSTERONE
    (TST) website, community, token-related information, and
    promotional activities. By participating in the TST
    community or applicable promotions, you acknowledge that
    you have read and understood these terms.
    </p>

    <section>
    <h2>01. General Terms</h2>
    <p>
    TESTOSTERONE (TST) is a cryptocurrency project of
    NORTHSOL COLLECTIVE, intended to build a community around
    its Ethereum token and associated ecosystem.
    </p>
    <p>
    These terms apply to visitors, community members,
    giveaway participants, and individuals interacting
    with TST-related services. Additional terms may apply
    to specific promotions or services.
    </p>
    <p>
    Nothing on this website constitutes an offer to sell
    securities, investment advice, financial advice, or
    a solicitation to purchase any financial product.
    </p>
    </section>

    <section>
    <h2>02. Token Information</h2>
    <p>
    TST is the token symbol used by the project. The
    Ethereum token contract source defines the following:
    </p>
    <ul>
    <li>Name: TESTOSTERONE</li>
    <li>Symbol: TST</li>
    <li>Network: Ethereum</li>
    <li>Standard: ERC-20</li>
    <li>Decimals: 18</li>
    <li>Initial supply defined in source: 100,000,000 TST</li>
    </ul>
    <p>
    The Ethereum contract source defines an initial
    supply of 100 million tokens and does not include
    a public function for creating additional tokens.
    Contract deployment and verification details must
    be checked independently.
    </p>
    <p>
    Any token trading as TST on another chain, including
    Solana, is unrelated to this Ethereum token unless
    NORTHSOL COLLECTIVE announces it on this website and
    @TST_COINS.
      </p>
      </section>

      <section>
      <h2>03. Token Allocation</h2>
      <p>
      The total supply is 100,000,000 TST. Additional minting
      is disabled. Whitepaper v1.0 records 60,000,000 TST for
      public distribution, 20,000,000 TST for Uniswap v2
      liquidity, 10,000,000 TST for Project Development over
      24 months, and 10,000,000 TST for the Community Treasury.
      The treasury spending cap is 2,000,000 TST per year.
      NORTHSOL COLLECTIVE holds no personal founder wallet.
      </p>
      <p>
      Founders 50 reserves 500,000 TST inside the Project
      Development allocation. The{" "}
      <Link className="inline-link" to="/allocation">allocation page</Link>{" "}
      is the public record.
      </p>
      </section>

      <section>
      <h2>04. Founders 50 Giveaway</h2>

      <p>
      The Founders 50 promotion recognizes the first 50
      participants who successfully complete all published
      participation requirements and pass verification.
      </p>

      <ul>
      <li>Maximum eligible participants: 50</li>
      <li>Entitlement: 10,000 TST per eligible participant</li>
      <li>Total reserved giveaway amount: 500,000 TST</li>
      </ul>

      <p>
      To qualify, participants must:
      </p>

      <ul>
      <li>Like the official TST announcement on X.</li>
      {useRegistrationMode() === 'solana' && (
        <li>Follow the official TST account on X.</li>
      )}
      <li>Repost the official announcement.</li>
      <li>Comment on the announcement with a public {useRegistrationMode() === 'solana' ? 'Solana wallet' : 'Ethereum wallet'} address.</li>
      <li>Join the official TST Discord community.</li>
      <li>Complete the official giveaway registration process.</li>
      </ul>

      <p>
      Participants are considered in the order their
      completed entries are received. A place is awarded
      only after the submitted requirements have been
      successfully verified. The first 50 participants
      to pass verification will qualify.
      </p>

      <p>
      Submitting an entry does not reserve a place.
      Incomplete, inaccurate, duplicate, fraudulent,
      or unverifiable entries may be rejected. If an
      entry is rejected, the next qualifying participant
      in the submission order may be considered.
      </p>

      <p>
      Each participant may receive only one giveaway
      entitlement. The project may request additional
      information reasonably necessary to verify
      participation and eligibility.
      </p>

      <p>
      {useRegistrationMode() === 'solana' ? (
        <>
        The Solana wallet address submitted in the X
        comment is used as an entry identifier. It is
        not necessarily the receiving address for the
        Ethereum distribution. Eligible participants
        will receive separate instructions for providing
        a compatible Ethereum receiving address.
        </>
      ) : (
        <>
        The Ethereum address submitted in the X comment is
        the Founders 50 entry address. It must be a 0x address
        with 40 hex characters. Solana addresses are not
        accepted. That address is the intended receiving
        address for the Ethereum distribution. Do not send a
        private key or a recovery phrase.
        </>
      )}
      </p>

      <p>
      The public promotion tracker may display participant
      entries and their verification progress. It does
      not guarantee eligibility or entitlement until
      verification is complete.
      </p>
      </section>

      <section>
      <h2>05. Vesting & Distribution</h2>
      <p>
      Each eligible Founders 50 participant is intended to
      receive an entitlement to 10,000 TST, distributed in
      ten equal installments.
      </p>
      <ul>
      <li>Initial installment: 1,000 TST (10%) at the planned launch.</li>
      <li>Remaining installments: 1,000 TST (10%) each, monthly thereafter.</li>
      <li>Total planned distribution: 10,000 TST per eligible participant.</li>
      </ul>
      <p>
      The planned distribution begins with the Ethereum
      mainnet launch, targeted for January 2027. Participants
      have 12 months to claim. Unclaimed tokens, including
      any unfilled slots, return to the Community Treasury.
      The exact claim mechanism will be published before launch.
      </p>
      <p>
      Giveaway entitlements are not transferable before
      distribution. Released tokens will be subject to the
      applicable blockchain network and wallet requirements.
      </p>
      </section>

      <section>
      <h2>06. Wallet Responsibilities</h2>
      <p>
      {useRegistrationMode() === 'solana' ? (
        <>
        Participants are responsible for submitting a correct
        Solana wallet address.
        </>
      ) : (
        <>
        Participants are responsible for submitting a correct
        Ethereum address. The registration form checks the
        EIP-55 checksum when the address uses mixed case.
        </>
      )}
        </p>
        <p>
        Participants must maintain access to their wallets and
        protect their private keys, recovery phrases, and
        authentication credentials. The TST project will never
        require a participant's private key or recovery phrase.
        </p>
        <p>
        Transactions submitted to a blockchain network may be
        irreversible. The project cannot guarantee recovery
        of tokens sent to an incorrect or inaccessible address.
        </p>
        </section>

        <section>
        <h2>07. Risks & Disclaimers</h2>
        <p>
        Cryptocurrency tokens involve significant risks,
        including price volatility, liquidity limitations,
        technological failures, regulatory changes, and
        possible loss of some or all value.
        </p>
        <p>
        Blockchain networks and smart contracts may contain
        vulnerabilities, experience outages, or behave
        unexpectedly. Transactions may be delayed, fail, or
        become irreversible.
        </p>
        <p>
        Nothing on this website guarantees token value,
        liquidity, exchange listings, future development,
        financial returns, or commercial success.
        </p>
        <p>
        Information is provided for general informational
        purposes and may change as the project develops.
        Participants should conduct their own research and
        make independent decisions.
        </p>
        </section>

        <section>
        <h2>08. Restrictions & Eligibility</h2>
        <p>
        Participation in TST promotions and community
        activities may be subject to additional eligibility
        requirements, geographic restrictions, and applicable
        laws.
        </p>
        <p>
        Participants must provide accurate information and
        comply with the published rules of each promotion.
        The project may reject entries involving fraud,
        manipulation, duplicate submissions, or attempts to
        circumvent eligibility requirements.
        </p>
        <p>
        Participants are responsible for determining whether
        their participation is lawful in their jurisdiction.
        The project may restrict or refuse participation where
        required by applicable law.
        </p>
        </section>

        <section>
        <h2>09. Changes & Updates</h2>
        <p>
        The TST project may update these Terms as the website,
        token ecosystem, promotions, and associated services
        develop.
        </p>
        <p>
        Updated terms will be published on this page with a
        revised last-updated date. Continued use of the website
        or participation in applicable activities after an
        update constitutes acknowledgment of the revised terms,
        to the extent permitted by applicable law.
        </p>
        </section>

        <section>
        <h2>10. Privacy & Personal Information</h2>
        <p>
        Information submitted through TST website forms and
        promotional activities may be collected and processed
        for purposes including registration, eligibility
          verification, fraud prevention, community administration,
          and token distribution.
          </p>
          <p>
          This information may include public wallet addresses,
          social media usernames, Discord identifiers, and
          information voluntarily submitted by participants.
          </p>
          <p>
          Public wallet addresses and blockchain transactions
          are generally visible to anyone using the relevant
          blockchain network. Participants should not submit
          private keys, recovery phrases, passwords, or other
          confidential credentials.
          </p>
          <p>
          Personal information is handled as described in the{" "}
          <Link className="inline-link" to="/privacy">privacy policy</Link>.
          </p>
          </section>

          <section>
          <h2>11. Intellectual Property</h2>
          <p>
          Unless otherwise stated, the TST website, branding,
          logos, graphics, written materials, and original
          project content are owned by or used with permission
          by the TST project.
          </p>
          <p>
          Visitors may share publicly available project
          information for personal and informational purposes,
          provided that the material is not misrepresented,
          altered to create misleading claims, or presented
          as an official endorsement without permission.
          </p>
          </section>

          <section>
          <h2>12. Third-Party Services</h2>
          <p>
          The TST website and community may link to or rely
          on third-party services, including blockchain
          networks, wallet providers, social media platforms,
          Discord, exchanges, and external websites.
          </p>
          <p>
          These services operate independently of TST.
          The project does not control their availability,
          security, policies, or actions and is not responsible
          for changes or interruptions caused by them.
            </p>
            <p>
            Users should review the terms and privacy policies
            of third-party services before using them.
            </p>
            </section>

            <section>
            <h2>13. Limitation of Liability</h2>
            <p>
            To the extent permitted by applicable law, the TST
            project and its contributors shall not be liable
            for indirect, incidental, consequential, or
              unforeseeable losses arising from the use of the
              website, participation in promotions, or interaction
              with blockchain networks and third-party services.
              </p>
              <p>
              Nothing in these terms excludes or limits liability
              where such exclusion or limitation is prohibited
              by applicable law.
              </p>
              </section>

              <section>
              <h2>14. Contact & Legal Notice</h2>
              <p>
              Questions about these terms or the TST project
              should be directed through the official
              communication channels published on this website.
              </p>
              <p>
              These terms are not a substitute for independent
              legal advice.
              </p>
              </section>

        </main>
        </Layout>
  );
}

function Community() {
  return (
    <Layout>
    <main className="subpage community-page">
    <p className="eyebrow">THE MOVEMENT</p>

    <h1>
    THE <span>COMMUNITY.</span>
    </h1>

    <p>
    TESTOSTERONE is the people following the TST project, talking about
    it, and reading the record published here. Official announcements
    go out on X. Conversation happens in Discord. This website holds
    the token facts, the allocation record, and the Founders 50 rules.
    </p>

    <p>
    Take part by following those channels and, if you choose, entering
    the Founders 50 under the published requirements. Read the{' '}
    <Link className="inline-link" to="/terms">terms</Link>
    {' '}and the{' '}
    <Link className="inline-link" to="/glossary">glossary</Link>
    {' '}first. Nothing here is a promise of token value, listings, or returns.
    </p>

    <h2>OFFICIAL CHANNELS</h2>

    <div className="community-grid">
    <a
    className="community-card"
    href="https://x.com/TST_COINS"
    target="_blank"
    rel="noopener noreferrer"
    >
    <p className="eyebrow">ANNOUNCEMENTS</p>
    <h3>X</h3>
    <p>Official posts from @TST_COINS, including campaign announcements.</p>
    <span>FOLLOW @TST_COINS</span>
    </a>

    <a
    className="community-card"
    href="https://discord.gg/P5zgp6tXTz"
    target="_blank"
    rel="noopener noreferrer"
    >
    <p className="eyebrow">CONVERSATION</p>
    <h3>Discord</h3>
    <p>The official server for questions and community discussion.</p>
    <span>JOIN THE SERVER</span>
    </a>

    <Link className="community-card" to="/">
    <p className="eyebrow">THE RECORD</p>
    <h3>Website</h3>
    <p>testosteronecoin.shop is the published home of the project.</p>
    <span>BACK TO THE HOME PAGE</span>
    </Link>
    </div>

    <h2>WAYS TO TAKE PART</h2>

    <div className="community-grid community-grid-pair">
    <Link className="community-card" to="/founders-50">
    <p className="eyebrow">CAMPAIGN</p>
    <h3>Founders 50</h3>
    <p>
    Fifty places, 10,000 TST each, inside the Project Development
    allocation. Registration uses a public {useRegistrationMode() === 'solana' ? 'Solana wallet' : 'Ethereum'} address.
    </p>
    <span>READ THE REQUIREMENTS</span>
    </Link>

    <Link className="community-card" to="/tracker">
    <p className="eyebrow">PUBLIC PROGRESS</p>
    <h3>Tracker</h3>
    <p>
    A read-only list of pending and eligible entries. Each row shows a
    slot, the public wallet address on the entry, and the four checks.
    </p>
    <span>OPEN THE TRACKER</span>
    </Link>

    <Link className="community-card" to="/allocation">
    <p className="eyebrow">SUPPLY</p>
    <h3>Allocation</h3>
    <p>
    The agreed 100,000,000 supply, the Founders 50 reserve, and the splits
    that are still only a discussion or a proposal.
    </p>
    <span>SEE THE RECORD</span>
    </Link>

    <Link className="community-card" to="/roadmap">
    <p className="eyebrow">PROJECT UPDATES</p>
    <h3>Roadmap</h3>
    <p>
    The published phases, including the planned Ethereum mainnet launch
    in January 2027.
    </p>
    <span>FOLLOW THE PHASES</span>
    </Link>
    </div>

    <section className="community-note">
    <h2>HOW ANNOUNCEMENTS WORK</h2>
    <p>
    Treat a post as official when it comes from @TST_COINS, the official
    Discord, or this website. The project does not publish a live member
    count here. Questions about a promotion go through those same channels.
    </p>
    </section>
    </main>
    </Layout>
  )
}


const trackerRequirements = [
  { key: 'x_liked_status', label: 'Liked post' },
  { key: 'x_reposted_status', label: 'Reposted post' },
  { key: 'x_wallet_commented_status', label: 'Wallet comment' },
  { key: 'discord_joined_status', label: 'Joined Discord' },
] as const

const liveTrackerRequirements = [
  { key: 'x_liked_status', label: 'Liked post' },
  { key: 'x_followed_status', label: 'Followed account' },
  { key: 'x_reposted_status', label: 'Reposted post' },
  { key: 'x_wallet_commented_status', label: 'Wallet comment' },
  { key: 'discord_joined_status', label: 'Joined Discord' },
] as const

function trackerStatusLabel(status: string) {
  switch (status) {
    case 'verified':
      return 'Verified'
    case 'eligible':
      return 'Eligible'
    case 'rejected':
      return 'Rejected'
    default:
      return 'Pending'
  }
}

function trackerStatusClass(status: string) {
  return `status status-${status}`
}

function PublicTracker({ refreshKey = 0 }: { refreshKey?: number }) {
  const registrationMode = useRegistrationMode()
  const visibleTrackerRequirements =
    registrationMode === 'solana' ? liveTrackerRequirements : trackerRequirements
  const [entries, setEntries] = useState<PublicEntry[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true

    async function loadEntries() {
      setLoading(true)
      setError('')

      const { data, error: supabaseError } = await supabase.rpc(
        'get_tst_public_entries'
      )

      if (!active) return

      if (supabaseError) {
        setError('The participant list could not be loaded.')
        setEntries([])
      } else {
        setEntries((data ?? []) as PublicEntry[])
      }

      setLoading(false)
    }

    loadEntries()

    return () => {
      active = false
    }
  }, [refreshKey])

  return (
    <div className="tracker-section">
    <div className="tracker-summary">
    <span>{entries.length} LISTED</span>
    <span>50 PLACE CAP</span>
    </div>

    {!loading && !error && entries.length > 0 && (
      <p className="tracker-scroll-hint">
      Swipe sideways to see every check. Rejected entries are not listed.
      </p>
    )}

    {loading && (
      <div className="tracker-empty">
      Loading participant list...
      </div>
    )}

    {!loading && error && (
      <div className="tracker-empty tracker-error" role="alert">
      {error}
      </div>
    )}

    {!loading && !error && entries.length === 0 && (
      <div className="tracker-empty">
      No participants have registered yet.
      </div>
    )}

    {!loading && !error && entries.length > 0 && (
      <div className="tracker-table-wrapper">
      <table className="tracker-table">
      <thead>
      <tr>
      <th scope="col">#</th>
      <th scope="col">PUBLIC ADDRESS</th>

      {visibleTrackerRequirements.map((requirement) => (
        <th scope="col" key={requirement.key}>
        {requirement.label}
        </th>
      ))}

      <th scope="col">ENTRY STATUS</th>
      </tr>
      </thead>

      <tbody>
      {entries.map((entry) => (
        <tr key={entry.participant_number}>
        <td>{entry.participant_number}</td>

        <td className="wallet-cell">
        {entry.wallet_display}
        </td>

        {visibleTrackerRequirements.map((requirement) => {
          const status = entry[requirement.key]

          return (
            <td key={requirement.key}>
            <span className={trackerStatusClass(status)}>
            {trackerStatusLabel(status)}
            </span>
            </td>
          )
        })}

        <td>
        <span className={trackerStatusClass(entry.entry_status)}>
        {trackerStatusLabel(entry.entry_status)}
        </span>
        </td>
        </tr>
      ))}
      </tbody>
      </table>
      </div>
    )}
    </div>
  )
}

function Founders50() {
  const registrationMode = useRegistrationMode()
  const solanaRegistration = registrationMode === 'solana'
  const [trackerRefresh, setTrackerRefresh] = useState(0)
  const [walletAddress, setWalletAddress] = useState('')
  const [socialHandle, setSocialHandle] = useState('')
  const [submissionUrl, setSubmissionUrl] = useState('')
  const [turnstileToken, setTurnstileToken] = useState('')
  const [turnstileResetKey, setTurnstileResetKey] = useState(0)
  const [registering, setRegistering] = useState(false)
  const [registrationMessage, setRegistrationMessage] = useState('')
  const [registrationError, setRegistrationError] = useState('')

  async function handleRegistration(
    event: React.FormEvent<HTMLFormElement>
  ) {
    event.preventDefault()
    setRegistrationMessage('')
    setRegistrationError('')

    if (!turnstileToken) {
      setRegistrationError('Please complete the security verification.')
      return
    }

    const checksummedWallet = solanaRegistration
      ? null
      : toChecksumAddress(walletAddress)

    if (!solanaRegistration && !checksummedWallet) {
      setRegistrationError(
        'Enter a valid Ethereum address. Solana addresses are not accepted.',
      )
      return
    }

    setRegistering(true)

    try {
      const { data, error: registrationSupabaseError } =
      await supabase.functions.invoke('founders-50-register', {
        body: solanaRegistration
          ? registerV5Payload({
              walletAddress,
              socialHandle,
              submissionUrl,
              turnstileToken,
            })
          : {
              walletAddress: checksummedWallet,
              socialHandle,
              submissionUrl,
              turnstileToken,
            },
      })

      if (registrationSupabaseError) {
        if (solanaRegistration) {
          let message = registrationSupabaseError.message

          if (
            'context' in registrationSupabaseError &&
            registrationSupabaseError.context instanceof Response
          ) {
            const responseBody = await registrationSupabaseError.context
              .clone()
              .json()
              .catch(() => null)

            if (
              responseBody &&
              typeof responseBody.error === 'string'
            ) {
              message = responseBody.error
            }
          }

          setRegistrationError(message)
        } else {
          setRegistrationError(
            await messageFromInvokeError(
              registrationSupabaseError,
              'We could not complete your registration. Please try again.',
            ),
          )
        }
        setTurnstileToken('')
        setTurnstileResetKey((key) => key + 1)
        return
      }

      setRegistrationMessage(
        data?.message ?? 'Your registration has been received.'
      )

      setWalletAddress('')
      setSocialHandle('')
      setSubmissionUrl('')
      setTurnstileToken('')
      setTurnstileResetKey((key) => key + 1)
      setTrackerRefresh((key) => key + 1)
    } catch {
      setRegistrationError(
        'Something went wrong. Please try again.'
      )
      setTurnstileToken('')
      setTurnstileResetKey((key) => key + 1)
    } finally {
      setRegistering(false)
    }
  }

  return (
    <Layout>
    <main className="subpage founders-page">
    <p className="eyebrow">THE FIRST 50</p>

    <h1>
    THE FOUNDERS <span>FIFTY.</span>
    </h1>

    <p>
    {solanaRegistration
      ? 'The first 50 eligible participants will receive an entitlement to claim 10,000 TST each at the planned January 2027 launch.'
      : 'The first 50 verified Ethereum addresses each have a claim on 10,000 TST, paid from the Project Development allocation at 1,000 TST per month for 10 months. The claim window is 12 months from the planned January 2027 launch. Unclaimed tokens return to the Community Treasury. The claim mechanism itself is planned and is not built.'}
    </p>

    <div className="token-stats founders-stats">
    <div>
    <strong>50</strong>
    <span>PARTICIPANTS</span>
    </div>

    <div>
    <strong>10,000</strong>
    <span>TST EACH</span>
    </div>

    <div>
    <strong>500K</strong>
    <span>TST RESERVED</span>
    </div>
    </div>

    <h2>HOW TO PARTICIPATE</h2>

    <div className="requirement-grid">
    {(solanaRegistration
      ? [
          'Like the official TST promotion post on X',
          'Follow the official TST account on X',
          'Repost the official TST promotion post',
          'Comment with a public Solana wallet address',
          'Join the official TST Discord',
        ]
      : [
          'Like the official TST promotion post on X',
          'Repost the official TST promotion post',
          'Comment with a public Ethereum wallet address',
          'Join the official TST Discord',
        ]
    ).map((requirement, index) => (
      <div key={requirement}>
      <strong>0{index + 1}</strong>
      <p>{requirement}</p>
      </div>
    ))}
    </div>
    <section className="registration-section">
    <h2>REGISTER YOUR WALLET</h2>

    <p>
    {solanaRegistration ? (
      <>
      Submit your Solana wallet and X username to enter the Founders 50.
      Your entry will be reviewed before eligibility is confirmed.
      </>
    ) : (
      <>
      Submit the public Ethereum address you used in the X comment, plus your
      X username. It must be a 0x address with 40 hex characters. Mixed case
      has to match <CryptoTerm term="eip-55" />. Solana addresses are not
      accepted. Your entry is reviewed before eligibility is confirmed.
      Never submit a private key or recovery phrase.
      </>
    )}
    </p>

    <form className="registration-form" onSubmit={handleRegistration}>
    <label htmlFor="founders-wallet">
    {solanaRegistration ? 'SOLANA WALLET ADDRESS' : 'ETHEREUM WALLET ADDRESS'}
    </label>
    <input
    id="founders-wallet"
    type="text"
    value={walletAddress}
    onChange={(event) => setWalletAddress(event.target.value.trim())}
    placeholder={solanaRegistration ? 'Your public Solana wallet address' : '0x...'}
    maxLength={solanaRegistration ? 44 : 42}
    spellCheck={solanaRegistration ? undefined : false}
    autoComplete="off"
    required
    />

    <label htmlFor="founders-x-handle">X USERNAME</label>
    <input
    id="founders-x-handle"
    type="text"
    value={socialHandle}
    onChange={(event) => setSocialHandle(event.target.value.trim())}
    placeholder="@username"
    maxLength={16}
    autoComplete="off"
    required
    />

    <label htmlFor="founders-submission-url">
    X POST LINK (OPTIONAL)
    </label>
    <input
    id="founders-submission-url"
    type="url"
    value={submissionUrl}
    onChange={(event) => setSubmissionUrl(event.target.value.trim())}
    placeholder="https://x.com/..."
    />

    <div className="registration-security">
    <TurnstileWidget
    onToken={setTurnstileToken}
    resetKey={turnstileResetKey}
    />
    </div>

    {registrationError && (
      <p className="registration-error" role="alert">
      {registrationError}
      </p>
    )}

    {registrationMessage && (
      <p className="registration-success" role="status">
      {registrationMessage}
      </p>
    )}

    <button
    className="gold-button"
    type="submit"
    disabled={registering || !turnstileToken}
    >
    {registering ? 'SUBMITTING...' : 'REGISTER FOR FOUNDERS 50'}
    </button>
    </form>
    </section>
    <h2>PARTICIPANT TRACKER</h2>

    <p>
    Follow participant registrations and verification progress
    for the Founders 50. The same list is on the public tracker.
    </p>

    <p>
    <Link className="text-button" to="/tracker">
    OPEN THE PUBLIC TRACKER
    </Link>
    </p>

    <PublicTracker refreshKey={trackerRefresh} />

      <p className="founders-disclaimer">
      Never share your private keys or recovery phrase. Participation
      requires only a public wallet address. The entitlement is
      non-transferable before claiming. No payment is required.
      </p>
      </main>
      </Layout>
  )
}




type AdminMfa =
  | { phase: 'checking' }
  | { phase: 'ready' }
  | { phase: 'enroll'; factorId: string; qr: string; secret: string }
  | { phase: 'verify'; factorId: string }
  | { phase: 'blocked'; message: string }

function Admin() {
  const [user, setUser] = useState<{ id: string; email?: string } | null>(null)
  const [loading, setLoading] = useState(() => supabaseConfigError === null)
  const [authorized, setAuthorized] = useState<boolean | null>(null)
  const [mfa, setMfa] = useState<AdminMfa>({ phase: 'checking' })
  const [mfaCode, setMfaCode] = useState('')
  const [error, setError] = useState('')
  const [entries, setEntries] = useState<AdminEntry[]>([])
  const [saving, setSaving] = useState(false)
  const [listVersion, setListVersion] = useState(0)

  const [wallet, setWallet] = useState('')
  const [handle, setHandle] = useState('')
  const [submissionUrl, setSubmissionUrl] = useState('')
  const [notes, setNotes] = useState('')
  const [correctionWallets, setCorrectionWallets] = useState<Record<string, string>>({})

  const requirements = [
    { key: 'x_liked_status', label: 'Liked X post' },
    { key: 'x_reposted_status', label: 'Reposted X post' },
    { key: 'x_wallet_commented_status', label: 'Wallet comment' },
    { key: 'discord_joined_status', label: 'Joined Discord' },
  ] as const

  useEffect(() => {
    if (supabaseConfigError) return

    let active = true

    async function loadSession() {
      const { data, error } = await supabase.auth.getSession()

      if (!active) return

        if (error) {
          setError('Sign-in could not be checked. Please try again.')
        }
          setUser(data.session?.user ?? null)
          setLoading(false)
    }

    loadSession()

    const { data: { subscription } } =
    supabase.auth.onAuthStateChange((_event, session) => {
      setUser(session?.user ?? null)
      setAuthorized(null)
      setMfa({ phase: 'checking' })
      setMfaCode('')
      setEntries([])
      setError('')
    })

    return () => {
      active = false
      subscription.unsubscribe()
    }
  }, [])

  useEffect(() => {
    let active = true

    async function checkAdmin() {
      if (!user) {
        setAuthorized(null)
        return
      }

      const { data, error } = await supabase.rpc('is_tst_admin')

      if (!active) return

        if (error) {
          setError('Administrator access could not be verified.')
          setAuthorized(false)
        } else {
          setAuthorized(data === true)
        }
    }

    checkAdmin()

    return () => {
      active = false
    }
  }, [user])

  useEffect(() => {
    if (authorized !== true) return

    let active = true

    async function prepareMfa() {
      const level = await supabase.auth.mfa.getAuthenticatorAssuranceLevel()

      if (!active) return

      if (level.error || level.data?.currentLevel === 'aal2') {
        if (level.error || !level.data) {
          setMfa({
            phase: 'blocked',
            message: 'Authenticator status could not be checked.',
          })
          return
        }

        setMfa({ phase: 'ready' })
        return
      }

      const factors = await supabase.auth.mfa.listFactors()

      if (!active) return

      if (factors.error || !factors.data) {
        setMfa({
          phase: 'blocked',
          message: 'Enable authenticator sign-in for this project before using admin actions.',
        })
        return
      }

      const verified = factors.data.totp.find((factor) => factor.status === 'verified')

      if (verified) {
        setMfa({ phase: 'verify', factorId: verified.id })
        return
      }

      for (const factor of factors.data.totp) {
        if (factor.status !== 'verified') {
          await supabase.auth.mfa.unenroll({ factorId: factor.id })
        }
      }

      if (!active) return

      const enrolled = await supabase.auth.mfa.enroll({
        factorType: 'totp',
        friendlyName: 'TST admin',
      })

      if (!active) return

      if (enrolled.error || !enrolled.data?.totp) {
        setMfa({
          phase: 'blocked',
          message: 'An authenticator could not be enrolled. Enable TOTP for this project, then sign in again.',
        })
        return
      }

      setMfa({
        phase: 'enroll',
        factorId: enrolled.data.id,
        qr: enrolled.data.totp.qr_code,
        secret: enrolled.data.totp.secret,
      })
    }

    void prepareMfa()

    return () => {
      active = false
    }
  }, [authorized])

  useEffect(() => {
    if (mfa.phase !== 'ready') return

    let active = true

    async function loadEntries() {
      setSaving(true)
      setError('')

      const result = await invokeAdmin({ action: 'list' })

      if (!active) return

      if (!result.ok) {
        setError(result.message)
        setEntries([])
      } else {
        setEntries(result.entries)
      }

      setSaving(false)
    }

    void loadEntries()

    return () => {
      active = false
    }
  }, [mfa.phase, listVersion])

  async function handleGitHubLogin() {
    if (supabaseConfigError) {
      setError(supabaseConfigError)
      return
    }

    setError('')

    const { error } = await supabase.auth.signInWithOAuth({
      provider: 'github',
      options: {
        redirectTo: `${window.location.origin}/admin`,
      },
    })

    if (error) {
      setError('GitHub sign-in could not be started.')
    }
  }

  async function handleLogout() {
    const { error } = await supabase.auth.signOut()

    if (error) {
      setError('Sign-out could not be completed. Please try again.')
      return
    }

    setUser(null)
    setAuthorized(null)
    setMfa({ phase: 'checking' })
    setMfaCode('')
    setEntries([])
  }

  async function confirmMfa(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()

    if (mfa.phase !== 'enroll' && mfa.phase !== 'verify') return

    const code = mfaCode.replace(/\s/g, '')

    if (!/^\d{6}$/.test(code)) {
      setError('Enter the 6-digit code from your authenticator.')
      return
    }

    setSaving(true)
    setError('')

    const challenge = await supabase.auth.mfa.challenge({ factorId: mfa.factorId })

    if (challenge.error || !challenge.data) {
      setError('The authenticator challenge could not be started.')
      setSaving(false)
      return
    }

    const verified = await supabase.auth.mfa.verify({
      factorId: mfa.factorId,
      challengeId: challenge.data.id,
      code,
    })

    if (verified.error) {
      setError('That authenticator code was not accepted.')
      setSaving(false)
      return
    }

    setMfaCode('')
    setMfa({ phase: 'ready' })
    setSaving(false)
  }

  async function addParticipant(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()

    const checksummedWallet = toChecksumAddress(wallet)
    const cleanHandle = handle.trim()

    if (!checksummedWallet) {
      setError('Enter a valid Ethereum address. Solana addresses are not accepted.')
      return
    }

    if (!cleanHandle) {
      setError('An X handle is required.')
      return
    }

    setSaving(true)
    setError('')

    const result = await invokeAdmin({
      action: 'create',
      walletAddress: checksummedWallet,
      socialHandle: cleanHandle,
      submissionUrl: submissionUrl.trim(),
      notes: notes.trim(),
    })

    if (!result.ok) {
      setError(result.message)
    } else {
      setWallet('')
      setHandle('')
      setSubmissionUrl('')
      setNotes('')
      setListVersion((version) => version + 1)
    }

    setSaving(false)
  }

  async function updateEntry(
    id: string,
    field: string,
    value: string
  ) {
    setSaving(true)
    setError('')

    const entry = entries.find(item => item.id === id)

    if (!entry) {
      setError('That participant could not be found. Refresh and try again.')
      setSaving(false)
      return
    }

    if (field === 'status' && value === 'eligible') {
      if (entry.wallet_correction_required) {
        setError(ADMIN_ERROR_TEXT.wallet_correction)
        setSaving(false)
        return
      }

      const requiredStatuses = [
        entry.x_liked_status,
        entry.x_reposted_status,
        entry.x_wallet_commented_status,
        entry.discord_joined_status,
      ]

      if (!requiredStatuses.every(status => status === 'verified')) {
        setError(
          'The four published requirements must be verified before an entry can be marked eligible.'
        )
        setSaving(false)
        return
      }
    }

    const result = await invokeAdmin({
      action: 'update',
      entryId: id,
      [field]: value,
    })

    if (!result.ok) {
      setError(result.message)
    } else {
      setListVersion((version) => version + 1)
    }

    setSaving(false)
  }

  async function correctWallet(id: string) {
    const checksum = toChecksumAddress(correctionWallets[id] ?? '')

    if (!checksum) {
      setError('Enter a valid Ethereum address. Solana addresses are not accepted.')
      return
    }

    setSaving(true)
    setError('')

    const result = await invokeAdmin({
      action: 'correct_wallet',
      entryId: id,
      walletAddress: checksum,
    })

    if (!result.ok) {
      setError(result.message)
    } else {
      setCorrectionWallets((current) => ({ ...current, [id]: '' }))
      setListVersion((version) => version + 1)
    }

    setSaving(false)
  }

  async function deleteEntry(id: string) {
    if (!window.confirm('Permanently delete this participant?')) return

    setSaving(true)
    setError('')

    const result = await invokeAdmin({
      action: 'delete',
      entryId: id,
    })

    if (!result.ok) {
      setError(result.message)
    } else {
      setListVersion((version) => version + 1)
    }

    setSaving(false)
  }

  function statusClass(status: string) {
    return `status status-${status}`
  }

  return (
    <Layout>
    <main className="subpage admin-page">
    <p className="eyebrow">RESTRICTED ACCESS</p>

    <h1>
    ADMIN <span>TERMINAL.</span>
    </h1>

    {loading && <p>Checking authentication...</p>}

    {!loading && !user && (
      <section className="admin-login">
      <h2>ADMIN SIGN IN</h2>
      <p>Continue securely with your GitHub account.</p>

      {supabaseConfigError && (
        <p className="config-error" role="alert">{supabaseConfigError}</p>
      )}

      <button
      className="gold-button"
      onClick={handleGitHubLogin}
      disabled={supabaseConfigError !== null}
      >
      CONTINUE WITH GITHUB
      </button>
      </section>
    )}

    {!loading && user && authorized === null && (
      <p>Verifying administrator permissions...</p>
    )}

    {!loading && user && authorized === false && (
      <section>
      <p className="tracker-error">
      Access denied. This account is not registered as a TST administrator.
      </p>

      <button className="gold-button" onClick={handleLogout}>
      SIGN OUT
      </button>
      </section>
    )}

    {!loading && user && authorized === true && mfa.phase === 'checking' && (
      <p>Checking authenticator...</p>
    )}

    {!loading && user && authorized === true && mfa.phase === 'blocked' && (
      <section className="admin-login">
      <p className="tracker-error">{mfa.message}</p>
      <button className="gold-button" onClick={handleLogout}>
      SIGN OUT
      </button>
      </section>
    )}

    {!loading && user && authorized === true && (mfa.phase === 'enroll' || mfa.phase === 'verify') && (
      <section className="admin-login">
      <h2>{mfa.phase === 'enroll' ? 'SET UP AUTHENTICATOR' : 'AUTHENTICATOR CODE'}</h2>
      <p>
      Admin changes stay locked until this session has a verified authenticator code.
      </p>
      {mfa.phase === 'enroll' && mfa.qr.startsWith('data:image/') && (
        <img className="mfa-qr" src={mfa.qr} alt="Authenticator setup code" />
      )}
      {mfa.phase === 'enroll' && (
        <p className="mfa-secret">
        Setup key: <code>{mfa.secret}</code>
        </p>
      )}
      <form onSubmit={confirmMfa}>
      <label htmlFor="admin-mfa-code">6-DIGIT CODE</label>
      <input
      id="admin-mfa-code"
      inputMode="numeric"
      autoComplete="one-time-code"
      value={mfaCode}
      onChange={(event) => setMfaCode(event.target.value)}
      maxLength={6}
      required
      />
      {error && (
        <p className="tracker-error" role="alert">{error}</p>
      )}
      <button className="gold-button" type="submit" disabled={saving}>
      {saving ? 'CHECKING...' : 'CONFIRM CODE'}
      </button>
      </form>
      <button className="gold-button" onClick={handleLogout}>
      SIGN OUT
      </button>
      </section>
    )}

    {!loading && user && authorized === true && mfa.phase === 'ready' && (
      <>
      <section className="admin-dashboard">
      <div className="tracker-summary">
      <span>ADMINISTRATOR SESSION</span>
      <span>{user.email ?? 'GitHub account'}</span>
      </div>

      <div className="token-stats">
      <div>
      <strong>{entries.length}</strong>
      <span>REGISTERED</span>
      </div>
      <div>
      <strong>{entries.filter(e => e.status === 'eligible').length}</strong>
      <span>ELIGIBLE</span>
      </div>
      <div>
      <strong>{Math.max(0, 50 - entries.length)}</strong>
      <span>SLOTS REMAINING</span>
      </div>
      </div>

      <h2>ADD PARTICIPANT</h2>

      <form className="admin-login" onSubmit={addParticipant}>
      <label htmlFor="participant-wallet">ETHEREUM WALLET ADDRESS</label>
      <input
      id="participant-wallet"
      value={wallet}
      onChange={e => setWallet(e.target.value.trim())}
      placeholder="0x..."
      maxLength={42}
      spellCheck={false}
      autoComplete="off"
      required
      />

      <label htmlFor="participant-handle">X HANDLE</label>
      <input
      id="participant-handle"
      value={handle}
      onChange={e => setHandle(e.target.value)}
      placeholder="@username"
      required
      />

      <label htmlFor="participant-url">SUBMISSION LINK (OPTIONAL)</label>
      <input
      id="participant-url"
      type="url"
      value={submissionUrl}
      onChange={e => setSubmissionUrl(e.target.value)}
      placeholder="https://x.com/..."
      />

      <label htmlFor="participant-notes">PRIVATE ADMIN NOTES (OPTIONAL)</label>
      <textarea
      id="participant-notes"
      value={notes}
      onChange={e => setNotes(e.target.value)}
      placeholder="Internal verification notes..."
      />

      <button
      className="gold-button"
      type="submit"
      disabled={saving}
      >
      {saving ? 'SAVING...' : 'ADD PARTICIPANT'}
      </button>
      </form>

      <h2>PARTICIPANT MANAGEMENT</h2>

      <div className="tracker-summary">
      <span>REGISTERED PARTICIPANTS</span>
      <button
      className="gold-button"
      onClick={() => setListVersion((version) => version + 1)}
      disabled={saving}
      >
      REFRESH
      </button>
      </div>

      {entries.length === 0 && (
        <div className="tracker-empty">
        No participants registered yet.
        </div>
      )}

      {entries.map((entry, index) => {
        const submissionHref = safeSubmissionHref(entry.submission_url)

        return (
        <section className="admin-entry" key={entry.id}>
        <div className="tracker-summary">
        <span>PARTICIPANT #{index + 1}</span>
        <span className={statusClass(entry.status)}>
        {entry.status}
        </span>
        </div>

        <p><strong>WALLET</strong></p>
        <p className="wallet-cell">{entry.wallet_address}</p>
        {entry.wallet_correction_required && (
          <form
            className="admin-login"
            onSubmit={(event) => {
              event.preventDefault()
              void correctWallet(entry.id)
            }}
          >
            <p>
              Ethereum address required. This registration is kept.
              It is not a Founders 50 participant until this wallet is
              replaced with an Ethereum address.
            </p>
            <label htmlFor={`correct-wallet-${entry.id}`}>REPLACEMENT ETHEREUM ADDRESS</label>
            <input
              id={`correct-wallet-${entry.id}`}
              value={correctionWallets[entry.id] ?? ''}
              onChange={(event) =>
                setCorrectionWallets((current) => ({
                  ...current,
                  [entry.id]: event.target.value.trim(),
                }))
              }
              placeholder="0x..."
              maxLength={42}
              spellCheck={false}
              autoComplete="off"
              required
            />
            <button className="gold-button" type="submit" disabled={saving}>
              {saving ? 'SAVING...' : 'REPLACE WITH ETHEREUM ADDRESS'}
            </button>
          </form>
        )}

        <p><strong>X HANDLE</strong></p>
        <p>{entry.social_handle || 'Not provided'}</p>

        <p><strong>SUBMITTED</strong></p>
        <p>{new Date(entry.submitted_at).toLocaleString()}</p>

        <h3>VERIFICATION REQUIREMENTS</h3>

        {requirements.map(requirement => (
          <div className="admin-verification" key={requirement.key}>
          <label>{requirement.label}</label>

          <select
          value={entry[requirement.key]}
          onChange={e =>
            updateEntry(entry.id, requirement.key, e.target.value)
          }
          disabled={saving}
          >
          <option value="pending">Pending</option>
          <option value="verified">Verified</option>
          <option value="rejected">Rejected</option>
          </select>
          </div>
        ))}

        <h3>ENTRY STATUS</h3>

        <select
        value={entry.status}
        onChange={e =>
          updateEntry(entry.id, 'status', e.target.value)
        }
        disabled={saving}
        >
        <option value="pending">Pending</option>
        <option value="eligible" disabled={entry.wallet_correction_required === true}>
          Eligible
        </option>
        <option value="rejected">Rejected</option>
        </select>

        {submissionHref && (
          <p>
          <a href={submissionHref} target="_blank" rel="noreferrer">
          VIEW SUBMISSION
          </a>
          </p>
        )}

        {entry.notes && (
          <p><strong>PRIVATE NOTES:</strong> {entry.notes}</p>
        )}

        <button
        className="gold-button"
        onClick={() => deleteEntry(entry.id)}
        disabled={saving || entry.wallet_correction_required === true}
        >
        DELETE PARTICIPANT
        </button>
        </section>
        )
      })}

      {error && (
        <p className="tracker-error">{error}</p>
      )}

      <button className="gold-button" onClick={handleLogout}>
      SIGN OUT
      </button>
      </section>
      </>
    )}

    {error && !authorized && (
      <p className="tracker-error">{error}</p>
    )}
    </main>
    </Layout>
  )
}

function TrackerPage() {
  const registrationMode = useRegistrationMode()

  return (
    <Layout>
    <main className="subpage founders-page">
    <p className="eyebrow">PUBLIC RECORD</p>

    <h1>
    PARTICIPANT <span>TRACKER.</span>
    </h1>

    <p>
    This page lists Founders 50 entries that are pending or eligible.
    Each row shows the slot number, the public wallet address recorded
    for that entry, like, {registrationMode === 'solana' ? 'follow, ' : ''}repost, comment, and Discord, and whether the
    entry is eligible. Notes, X handles, and emails stay off this page.
    The page cannot change a record.
    </p>

    <PublicTracker />

    <p className="founders-disclaimer">
    A verified label means that check is marked verified in the
    project record. Claiming is separate and follows the published
    launch schedule.
    </p>
    </main>
    </Layout>
  )
}

function App({
  registrationMode = 'ethereum',
}: {
  registrationMode?: RegistrationMode
}) {
  return (
    <RegistrationModeProvider mode={registrationMode}>
    <Routes>
    <Route path="/" element={<Home />} />
    <Route path="/tokenomics" element={<Tokenomics />} />
    <Route path="/allocation" element={<Allocation />} />
    <Route path="/roadmap" element={<Roadmap />} />
    <Route path="/whitepaper" element={<Whitepaper />} />
    <Route path="/governance" element={<Governance />} />
    <Route path="/community" element={<Community />} />
    <Route path="/founders-50" element={<Founders50 />} />
    <Route path="/tracker" element={<TrackerPage />} />
    <Route path="/admin" element={<Admin />} />
    <Route path="/glossary" element={<Glossary />} />
    <Route path="/terms" element={<Terms />} />
    <Route path="/privacy" element={<Privacy />} />
    <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
    </RegistrationModeProvider>
  )
}

export default App
