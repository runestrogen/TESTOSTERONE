import CryptoTerm from "./components/CryptoTerm";
import { glossary } from "./data/glossary";
import { useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { Link, Routes, Route, useLocation } from 'react-router-dom'
import { supabase } from './lib/supabase'
import { safeSubmissionHref } from './lib/safeSubmissionHref'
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
    aria-label={menuOpen ? 'Close site menu' : 'Open site menu'}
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
    <Link to="/whitepaper" onClick={closeMenu}>WHITEPAPER</Link>
    <Link to="/roadmap" onClick={closeMenu}>ROADMAP</Link>
    <Link to="/community" onClick={closeMenu}>COMMUNITY</Link>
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
    <small>© 2026 TESTOSTERONE. ALL RIGHTS RESERVED.</small>
    </footer>
  )
}

function Layout({ children }: { children: ReactNode }) {
  return (
    <>
    <a className="skip-link" href="#main">Skip to content</a>
    <Navbar />
    {children}
    <Footer />
    </>
  )
}

function Home() {
  return (
    <Layout>
    <main id="main">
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
    TESTOSTERONE is more than a token. It is a community-driven
    project built around strength, individuality, and shared ambition.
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
    <main id="main" className="subpage">
    <p className="eyebrow">THE ECONOMICS</p>
    <h1>
    TOKEN<span>OMICS.</span>
    </h1>

    <p>100,000,000 TST — fixed total supply.</p>

    <p>
    Whitepaper v1.0 records 60,000,000 TST public distribution, 20,000,000 TST
    liquidity, 10,000,000 TST Project Development, and 10,000,000 TST Community
    Treasury. Founders 50 is 500,000 TST inside Project Development. The
    contract is not deployed, and no official address is published.
    </p>

    <p>
    The four allocation rows are on the
    <Link className="text-button" to="/allocation">allocation page</Link>
    and in the
    <Link className="text-button" to="/whitepaper">whitepaper</Link>.
    </p>

    <p>
    TST is a <CryptoTerm term="token" /> built for the
    <CryptoTerm term="ethereum" /> network. It follows the
    <CryptoTerm term="erc-20" /> standard, which allows compatible
    wallets and applications to interact with it.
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
    <main id="main" className="subpage allocation-page">
    <p className="eyebrow">THE DISTRIBUTION</p>
    <h1>
    TOKEN <span>ALLOCATION.</span>
    </h1>

    <p>
    Whitepaper v1.0, published by NORTHSOL COLLECTIVE, fixes the
    <CryptoTerm term="total-supply" /> at 100,000,000 TST.
    Additional minting is disabled. There is no personal founder wallet.
    The four categories below are the record.
    </p>

    <div className="token-stats">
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
    Founders 50 is 500,000 TST inside Project Development: 50 participants
    at 10,000 TST each. Each place is planned to vest at 1,000 TST per month
    for 10 months. Unclaimed tokens return to the Community Treasury after a
    12-month claim window.
    </p>
    <p>
    Whitepaper v1.0 describes Ethereum receiving addresses for the later
    claim. The live registration form on this website still collects the
    current campaign wallet format. Those two states are different until the
    registration cutover is complete.
    </p>
    <p>
    Eligibility and the published schedule are on the
    <Link className="text-button" to="/founders-50">Founders 50 page</Link>
    and in the
    <Link className="text-button" to="/terms">terms</Link>.
    </p>
    </section>

    <section>
    <h2>WHAT IS NOT LIVE</h2>
    <ul className="allocation-list">
    <li>No official TST contract is deployed.</li>
    <li>No Uniswap pool or LP burn has happened.</li>
    <li>Project wallet addresses are published on launch day. None are live yet.</li>
    <li>This page does not publish a circulating-supply number.</li>
    </ul>
    </section>

    <p>
    Earlier splits discussed before Whitepaper v1.0 are superseded by the
    table on this page. The full document is the
    <Link className="text-button" to="/whitepaper">whitepaper</Link>.
    </p>
    </main>
    </Layout>
  )
}

function Roadmap() {
  return (
    <Layout>
    <main id="main" className="subpage">
    <p className="eyebrow">THE JOURNEY</p>
    <h1>
    THE <span>ROADMAP.</span>
    </h1>

    <div className="roadmap-list">
    <section>
    <h2>PHASE 01 — FOUNDATION</h2>
    <p>
    Project identity, token development, and community foundations.
    </p>
    </section>

    <section>
    <h2>PHASE 02 — COMMUNITY</h2>
    <p>
    Community growth, campaign activities, and project awareness.
    </p>
    </section>

    <section>
    <h2>PHASE 03 — LAUNCH</h2>
    <p>Planned Ethereum mainnet launch in January 2027.</p>
    </section>
    </div>
    </main>
    </Layout>
  )
}

function Whitepaper() {
  return (
    <Layout>
    <main id="main" className="subpage">
    <p className="eyebrow">THE DOCUMENTATION</p>
    <h1>
    THE <span>WHITEPAPER.</span>
    </h1>
    <p>
    Whitepaper v1.0 is the current project record from NORTHSOL COLLECTIVE.
    It is a pre-launch document. The TST contract is not deployed, and no
    official address is published.
    </p>
    <p>
    Planned Ethereum mainnet launch: January 2027. Holding TST does not
    promise profits, price targets, or financial returns.
    </p>
    <p>
    <a className="gold-button" href="/documents/TST-WHITEPAPER-v1.0.pdf">
    DOWNLOAD THE PDF
    </a>
    </p>
    <p>
    <a className="text-button" href="/documents/TST-WHITEPAPER-v1.0.md">
    Read the Markdown source
    </a>
    </p>
    <p>
    The live Founders 50 form still uses the current campaign registration
    path. Whitepaper v1.0 describes the planned Ethereum claim address.
    Check the Founders 50 page for the form that is actually open.
    </p>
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
    <main id="main" className="subpage glossary-page">
    <p className="eyebrow">THE KNOWLEDGE BASE</p>

    <h1>
    THE <span>GLOSSARY.</span>
    </h1>

    <p>
    New to crypto? Explore our beginner-friendly explanations
    of blockchain, tokens, trading, and the TST ecosystem.
    </p>

    <label className="glossary-search-label" htmlFor="glossary-search">
    Search glossary terms
    </label>
    <input
    id="glossary-search"
    type="search"
    className="glossary-search"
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
    <main id="main" className="subpage terms-page">
    <p className="eyebrow">THE LEGAL FRAMEWORK</p>

    <h1>
    TERMS <span>& CONDITIONS.</span>
    </h1>

    <p>Last updated: December 17, 2026</p>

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
    TESTOSTERONE (TST) is a cryptocurrency project intended
    to build a community around its digital token and
    associated ecosystem.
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
    Any TST token associated with another blockchain,
    including Solana, must be distinguished from the
    Ethereum token unless an official migration,
    bridging, or interoperability arrangement is
    formally announced.
      </p>
      </section>

      <section>
      <h2>03. Token Allocation</h2>
      <p>
      Whitepaper v1.0 records a fixed supply of 100,000,000 TST.
      Additional minting is disabled. The four categories are
      60,000,000 TST public distribution, 20,000,000 TST liquidity,
      10,000,000 TST Project Development, and 10,000,000 TST
      Community Treasury.
      </p>
      <p>
      The Founders 50 campaign reserves 500,000 TST inside
      Project Development. The <Link to="/allocation">allocation page</Link> records
      those four rows. No official contract, pool, or wallet
      address is live yet.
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
      <li>Follow the official TST account on X.</li>
      <li>Repost the official announcement.</li>
      <li>Comment on the announcement with a public Solana wallet address.</li>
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
      The Solana wallet address submitted in the X
      comment is used as an entry identifier. It is
      not necessarily the receiving address for the
      Ethereum distribution. Eligible participants
      will receive separate instructions for providing
      a compatible Ethereum receiving address.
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
      The planned distribution is intended to begin with the
      Ethereum mainnet launch, currently targeted for January
      2027. Actual timing is subject to launch readiness and
      deployment of the relevant distribution mechanism.
      </p>
      <p>
      The project intends to use an automated vesting
      mechanism for distribution once operational. The
      deployed smart contract and its actual configuration
      will govern technical execution and release conditions.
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
      Participants are responsible for providing a correct,
      compatible Ethereum receiving address when requested
      for token distribution.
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
          Personal information will be handled in accordance
          with the project's applicable privacy practices
          and relevant privacy legislation. A separate Privacy
          Policy will explain collection, use, storage, retention,
          disclosure, and participant rights.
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
              These terms are a project draft and should not
              be treated as a substitute for independent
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
    <main id="main" className="subpage community-page">
    <p className="eyebrow">JOIN THE MOVEMENT</p>

    <h1>
    THE <span>COMMUNITY.</span>
    </h1>

    <p>
    TESTOSTERONE is more than a token. It's a community built around
    conviction, independence, and shared ambition.
    </p>

    <div className="community-links">
    <a
    className="gold-button"
    href="https://discord.gg/P5zgp6tXTz"
    target="_blank"
    rel="noopener noreferrer"
    >
    JOIN OUR DISCORD ↗
    </a>

    <a
    className="community-secondary-button"
    href="https://x.com/TST_COINS"
    target="_blank"
    rel="noopener noreferrer"
    >
    FOLLOW US ON X ↗
    </a>
    </div>

    <section className="community-founders">
    <p className="eyebrow">BE PART OF THE BEGINNING</p>
    <h2>FOUNDERS 50</h2>
    <p>
    Join the Founders 50 campaign and follow the first chapter of
    the TESTOSTERONE community.
    </p>
    <Link className="text-button" to="/founders-50">
    EXPLORE FOUNDERS 50 ↗
    </Link>
    </section>
    </main>
    </Layout>
  )
}


const trackerRequirements = [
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
        console.error('Public tracker Supabase error:', supabaseError)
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
    <span>PARTICIPANT PROGRESS</span>
    <span>{entries.length} / 50 PARTICIPANTS</span>
    </div>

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
      <th scope="col">WALLET ADDRESS</th>

      {trackerRequirements.map((requirement) => (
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

        {trackerRequirements.map((requirement) => {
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

    setRegistering(true)

    try {
      const { data, error: registrationSupabaseError } =
      await supabase.functions.invoke('founders-50-register', {
        body: {
          walletAddress,
          socialHandle,
          submissionUrl,
          turnstileToken,
        },
      })

      if (registrationSupabaseError) {
        let message = 'Registration could not be completed. Please try again.'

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
            typeof responseBody.error === 'string' &&
            responseBody.error.length > 0 &&
            responseBody.error.length <= 180
          ) {
            message = responseBody.error
          }
        }

        setRegistrationError(message)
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
    } catch (err) {
      console.error('Registration error:', err)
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
    <main id="main" className="subpage founders-page">
    <p className="eyebrow">THE FIRST 50</p>

    <h1>
    THE FOUNDERS <span>FIFTY.</span>
    </h1>

    <p>
    The first 50 eligible participants will receive an entitlement
    to claim 10,000 TST each at the planned January 2027 launch.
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
    {[
      'Like the official TST promotion post on X',
      'Follow the official TST account on X',
      'Repost the official TST promotion post',
      'Comment with a public Solana wallet address',
      'Join the official TST Discord',
    ].map((requirement, index) => (
      <div key={requirement}>
      <strong>0{index + 1}</strong>
      <p>{requirement}</p>
      </div>
    ))}
    </div>
    <section className="registration-section">
    <h2>REGISTER YOUR WALLET</h2>

    <p>
    Submit your Solana wallet and X username to enter the Founders 50.
    Your entry will be reviewed before eligibility is confirmed.
    </p>

    <form className="registration-form" onSubmit={handleRegistration}>
    <label htmlFor="founders-wallet">SOLANA WALLET ADDRESS</label>
    <input
    id="founders-wallet"
    type="text"
    value={walletAddress}
    onChange={(event) => setWalletAddress(event.target.value.trim())}
    placeholder="Your public Solana wallet address"
    maxLength={44}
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




function Admin() {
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
  }

  const [user, setUser] = useState<{ id: string; email?: string } | null>(null)
  const [loading, setLoading] = useState(true)
  const [authorized, setAuthorized] = useState<boolean | null>(null)
  const [error, setError] = useState('')
  const [entries, setEntries] = useState<AdminEntry[]>([])
  const [saving, setSaving] = useState(false)

  const [wallet, setWallet] = useState('')
  const [handle, setHandle] = useState('')
  const [submissionUrl, setSubmissionUrl] = useState('')
  const [notes, setNotes] = useState('')

  const requirements = [
    { key: 'x_liked_status', label: 'Liked X post' },
    { key: 'x_followed_status', label: 'Followed X account' },
    { key: 'x_reposted_status', label: 'Reposted X post' },
    { key: 'x_wallet_commented_status', label: 'Wallet comment' },
    { key: 'discord_joined_status', label: 'Joined Discord' },
  ] as const

  useEffect(() => {
    let active = true

    async function loadSession() {
      const { data, error } = await supabase.auth.getSession()

      if (!active) return

        if (error) setError('Administrator session could not be checked.')
          setUser(data.session?.user ?? null)
          setLoading(false)
    }

    loadSession()

    const { data: { subscription } } =
    supabase.auth.onAuthStateChange((_event, session) => {
      setUser(session?.user ?? null)
      setAuthorized(null)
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
          setError('Administrator permissions could not be verified.')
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

  async function loadEntries() {
    setSaving(true)
    setError('')

    const { data, error } = await supabase
    .from('giveaway_entries')
    .select('*')
    .order('submitted_at', { ascending: true })

    if (error) {
      setError('Participant records could not be loaded.')
    } else {
      setEntries((data ?? []) as AdminEntry[])
    }

    setSaving(false)
  }

  useEffect(() => {
    if (authorized !== true) return

    let active = true

    async function loadAuthorizedEntries() {
      const { data, error } = await supabase
      .from('giveaway_entries')
      .select('*')
      .order('submitted_at', { ascending: true })

      if (!active) return

      if (error) {
        setError('Participant records could not be loaded.')
      } else {
        setEntries((data ?? []) as AdminEntry[])
      }
    }

    void loadAuthorizedEntries()

    return () => {
      active = false
    }
  }, [authorized])

  async function handleGitHubLogin() {
    setError('')

    const { error } = await supabase.auth.signInWithOAuth({
      provider: 'github',
      options: {
        redirectTo: `${window.location.origin}/admin`,
      },
    })

    if (error) setError('GitHub sign-in could not be started.')
  }

  async function handleLogout() {
    const { error } = await supabase.auth.signOut()

    if (error) {
      setError('Sign-out could not be completed.')
      return
    }

    setUser(null)
    setAuthorized(null)
    setEntries([])
  }

  async function addParticipant(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()

    const cleanWallet = wallet.trim()
    const cleanHandle = handle.trim()

    if (!/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(cleanWallet)) {
      setError('Please enter a valid-looking Solana wallet address.')
      return
    }

    if (!cleanHandle) {
      setError('An X handle is required.')
      return
    }

    setSaving(true)
    setError('')

    const { error } = await supabase
    .from('giveaway_entries')
    .insert({
      wallet_address: cleanWallet,
      social_handle: cleanHandle,
      submission_url: submissionUrl.trim() || null,
            notes: notes.trim() || null,
            status: 'pending',
    })

    if (error) {
      setError('The participant could not be added.')
    } else {
      setWallet('')
      setHandle('')
      setSubmissionUrl('')
      setNotes('')
      await loadEntries()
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
      setError('Participant not found. Please refresh and try again.')
      setSaving(false)
      return
    }

    if (field === 'status' && value === 'eligible') {
      const requiredStatuses = [
        entry.x_liked_status,
        entry.x_followed_status,
        entry.x_reposted_status,
        entry.x_wallet_commented_status,
        entry.discord_joined_status,
      ]

      if (!requiredStatuses.every(status => status === 'verified')) {
        setError(
          'Cannot mark this participant Eligible. All five requirements must be verified first.'
        )
        setSaving(false)
        return
      }
    }

    const updates: Record<string, string | null> = {
      [field]: value,
    }

    const verificationTimestampFields: Record<string, string> = {
      x_liked_status: 'x_liked_verified_at',
      x_followed_status: 'x_followed_verified_at',
      x_reposted_status: 'x_reposted_verified_at',
      x_wallet_commented_status: 'x_wallet_commented_verified_at',
      discord_joined_status: 'discord_joined_verified_at',
    }

    if (verificationTimestampFields[field]) {
      updates[verificationTimestampFields[field]] =
      value === 'verified' ? new Date().toISOString() : null
    }

    if (field === 'status') {
      updates.verified_at =
      value === 'eligible' ? new Date().toISOString() : null
    }

    const { error } = await supabase
    .from('giveaway_entries')
    .update(updates)
    .eq('id', id)

    if (error) {
      setError('The participant record could not be updated.')
    } else {
      await loadEntries()
    }

    setSaving(false)
  }


  async function deleteEntry(id: string) {
    if (!window.confirm('Permanently delete this participant?')) return

      setSaving(true)
      setError('')

      const { error } = await supabase
      .from('giveaway_entries')
      .delete()
      .eq('id', id)

      if (error) {
        setError('The participant record could not be deleted.')
      } else {
        await loadEntries()
      }

      setSaving(false)
  }

  function statusClass(status: string) {
    return `status status-${status}`
  }

  return (
    <Layout>
    <main id="main" className="subpage admin-page">
    <p className="eyebrow">RESTRICTED ACCESS</p>

    <h1>
    ADMIN <span>TERMINAL.</span>
    </h1>

    {loading && <p>Checking authentication...</p>}

    {!loading && !user && (
      <section className="admin-login">
      <h2>ADMIN SIGN IN</h2>
      <p>Continue securely with your GitHub account.</p>

      <button className="gold-button" onClick={handleGitHubLogin}>
      CONTINUE WITH GITHUB
      </button>
      </section>
    )}

    {!loading && user && authorized === null && (
      <p>Verifying administrator permissions...</p>
    )}

    {!loading && user && authorized === false && (
      <section>
      <p className="tracker-error" role="alert">
      Access denied. This account is not registered as a TST administrator.
      </p>

      <button className="gold-button" onClick={handleLogout}>
      SIGN OUT
      </button>
      </section>
    )}

    {!loading && user && authorized === true && (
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
      <label htmlFor="participant-wallet">SOLANA WALLET ADDRESS</label>
      <input
      id="participant-wallet"
      value={wallet}
      onChange={e => setWallet(e.target.value)}
      placeholder="Enter public Solana wallet"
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
      onClick={loadEntries}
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

      {entries.map((entry, index) => (
        <section className="admin-entry" key={entry.id}>
        <div className="tracker-summary">
        <span>PARTICIPANT #{index + 1}</span>
        <span className={statusClass(entry.status)}>
        {entry.status}
        </span>
        </div>

        <p><strong>WALLET</strong></p>
        <p className="wallet-cell">{entry.wallet_address}</p>

        <p><strong>X HANDLE</strong></p>
        <p>{entry.social_handle || 'Not provided'}</p>

        <p><strong>SUBMITTED</strong></p>
        <p>{new Date(entry.submitted_at).toLocaleString()}</p>

        <h3>VERIFICATION REQUIREMENTS</h3>

        {requirements.map(requirement => (
          <div className="admin-verification" key={requirement.key}>
          <label htmlFor={`admin-${entry.id}-${requirement.key}`}>{requirement.label}</label>

          <select
          id={`admin-${entry.id}-${requirement.key}`}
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

        <label className="sr-only" htmlFor={`admin-${entry.id}-status`}>Entry status</label>
        <select
        id={`admin-${entry.id}-status`}
        value={entry.status}
        onChange={e =>
          updateEntry(entry.id, 'status', e.target.value)
        }
        disabled={saving}
        >
        <option value="pending">Pending</option>
        <option value="eligible">Eligible</option>
        <option value="rejected">Rejected</option>
        </select>

        {safeSubmissionHref(entry.submission_url) && (
          <p>
          <a href={safeSubmissionHref(entry.submission_url) ?? undefined} target="_blank" rel="noopener noreferrer">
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
        disabled={saving}
        >
        DELETE PARTICIPANT
        </button>
        </section>
      ))}

      {error && (
        <p className="tracker-error" role="alert">{error}</p>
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
  return (
    <Layout>
    <main id="main" className="subpage founders-page">
    <p className="eyebrow">PUBLIC RECORD</p>

    <h1>
    PARTICIPANT <span>TRACKER.</span>
    </h1>

    <p>
    This page lists Founders 50 entries that are pending or eligible.
    Each wallet is shortened to its first and last characters. The
    page only reads the public record.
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

const PAGE_TITLES: Record<string, string> = {
  '/': 'TESTOSTERONE | Strength Is Wealth',
  '/tokenomics': 'Tokenomics | TESTOSTERONE',
  '/allocation': 'Allocation | TESTOSTERONE',
  '/roadmap': 'Roadmap | TESTOSTERONE',
  '/whitepaper': 'Whitepaper | TESTOSTERONE',
  '/community': 'Community | TESTOSTERONE',
  '/founders-50': 'Founders 50 | TESTOSTERONE',
  '/tracker': 'Tracker | TESTOSTERONE',
  '/glossary': 'Glossary | TESTOSTERONE',
  '/terms': 'Terms | TESTOSTERONE',
  '/admin': 'Admin | TESTOSTERONE',
}

const PAGE_DESCRIPTIONS: Record<string, string> = {
  '/': 'TESTOSTERONE (TST). Strength Is Wealth. Ethereum meme coin planned for January 2027. The official contract is not deployed yet.',
  '/tokenomics': 'TESTOSTERONE tokenomics from Whitepaper v1.0. Fixed 100,000,000 TST supply. The official contract is not deployed yet.',
  '/allocation': 'TESTOSTERONE allocation from Whitepaper v1.0: 60% public, 20% liquidity, 10% Project Development, 10% Community Treasury.',
  '/roadmap': 'TESTOSTERONE roadmap. Planned Ethereum launch in January 2027. No official contract is deployed yet.',
  '/whitepaper': 'TESTOSTERONE Whitepaper v1.0. Pre-launch project record. The official contract is not deployed yet.',
  '/community': 'Official TESTOSTERONE community channels. Discord and X are the published public links.',
  '/founders-50': 'Founders 50 registration currently uses a public Solana wallet address. Claiming follows the planned January 2027 launch.',
  '/tracker': 'Public Founders 50 tracker. Wallet addresses are shortened. This page only reads the public record.',
  '/glossary': 'Beginner glossary for TESTOSTERONE terms. Definitions do not describe a live token contract.',
  '/terms': 'TESTOSTERONE Founders 50 terms. Live registration currently uses a public Solana wallet address.',
  '/admin': 'TESTOSTERONE admin. This page is not part of the public site.',
}

function NotFound() {
  return (
    <Layout>
    <main id="main" className="subpage">
    <p className="eyebrow">NOT FOUND</p>
    <h1>
    THIS PAGE IS <span>NOT HERE.</span>
    </h1>
    <p>The requested path is not part of the TESTOSTERONE site.</p>
    <Link className="gold-button" to="/">RETURN HOME</Link>
    </main>
    </Layout>
  )
}

function App() {
  const location = useLocation()

  useEffect(() => {
    const title = PAGE_TITLES[location.pathname] ?? 'Page not found | TESTOSTERONE'
    const description = PAGE_DESCRIPTIONS[location.pathname] ?? 'The requested path is not part of the TESTOSTERONE site.'
    const url = `https://testosteronecoin.shop${location.pathname === '/' ? '/' : location.pathname}`

    document.title = title

    const setMeta = (selector: string, attribute: string, value: string) => {
      const element = document.head.querySelector(selector)
      if (element) element.setAttribute(attribute, value)
    }

    setMeta('meta[name="description"]', 'content', description)
    setMeta('meta[property="og:title"]', 'content', title)
    setMeta('meta[property="og:description"]', 'content', description)
    setMeta('meta[property="og:url"]', 'content', url)
    setMeta('meta[name="twitter:title"]', 'content', title)
    setMeta('meta[name="twitter:description"]', 'content', description)
    setMeta('link[rel="canonical"]', 'href', url)
  }, [location.pathname])

  return (
    <Routes>
    <Route path="/" element={<Home />} />
    <Route path="/tokenomics" element={<Tokenomics />} />
    <Route path="/allocation" element={<Allocation />} />
    <Route path="/roadmap" element={<Roadmap />} />
    <Route path="/whitepaper" element={<Whitepaper />} />
    <Route path="/community" element={<Community />} />
    <Route path="/founders-50" element={<Founders50 />} />
    <Route path="/tracker" element={<TrackerPage />} />
    <Route path="/glossary" element={<Glossary />} />
    <Route path="/terms" element={<Terms />} />
    <Route path="/admin" element={<Admin />} />
    <Route path="*" element={<NotFound />} />
    </Routes>
  )
}

export default App
