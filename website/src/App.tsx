import './App.css'

function App() {
  return (
    <main>
    <nav className="navbar">
    <div className="brand">
    <span className="brand-mark">T</span>
    <span>TESTOSTERONE</span>
    </div>

    <div className="nav-links">
    <a href="#about">ABOUT</a>
    <a href="#token">TOKEN</a>
    <a href="#community">COMMUNITY</a>
    </div>

    <a className="nav-button" href="#token">EXPLORE TST</a>
    </nav>

    <section className="hero">
    <div className="hero-content">
    <p className="eyebrow">THE CURRENCY OF CONVICTION</p>
    <h1>STRENGTH<br />IS <span>WEALTH.</span></h1>
    <p className="hero-description">
    A token built on confidence, competition, and a healthy
    amount of internet-fueled testosterone.
    </p>
    <div className="hero-actions">
    <a href="#token" className="gold-button">DISCOVER TST ↗</a>
    <a href="#about" className="text-button">THE PHILOSOPHY</a>
    </div>
    </div>

    <div className="hero-emblem">
    <div className="emblem-circle">
    <span>T</span>
    </div>
    <p>EST. ON ETHEREUM</p>
    </div>

    <div className="hero-footer">
    <span>BUILT DIFFERENT.</span>
    <span>ETHEREUM · ERC-20</span>
    <span>100,000,000 TST</span>
    </div>
    </section>

    <section id="about" className="about">
    <p className="eyebrow">01 — THE PHILOSOPHY</p>
    <h2>NOT YOUR AVERAGE<br /> <span>MEME COIN.</span></h2>
    <p>
    TESTOSTERONE is a community-driven meme token inspired by
    the culture of crypto, exaggerated confidence, and the
    pursuit of legendary status.
    </p>
    </section>

    <section id="token" className="token">
    <p className="eyebrow">02 — THE TOKEN</p>
    <h2>MEET <span>TST.</span></h2>
    <div className="token-stats">
    <div><strong>100M</strong><span>FIXED SUPPLY</span></div>
    <div><strong>ETH</strong><span>BLOCKCHAIN</span></div>
    <div><strong>ERC-20</strong><span>TOKEN STANDARD</span></div>
    </div>
    </section>

    <footer id="community">
    <span className="footer-brand">TESTOSTERONE</span>
    <p>STRENGTH IS WEALTH.</p>
    <small>© 2026 TESTOSTERONE. ALL RIGHTS RESERVED.</small>
    </footer>
    </main>
  )
}

export default App
