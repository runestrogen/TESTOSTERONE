import { Link } from "react-router-dom"
import { useRegistrationMode } from "../lib/registrationMode"

export default function PrivacyPage() {
  const registrationMode = useRegistrationMode()

  return (
    <>
      <p className="eyebrow">THE RECORD</p>
      <h1>
        PRIVACY <span>POLICY.</span>
      </h1>
      <p>Last updated: December 17, 2026</p>
      <p>
        This policy describes what testosteronecoin.shop collects when you
        read the site or register for Founders 50. NORTHSOL COLLECTIVE
        operates the site. It is not a promise that a lawyer has reviewed
        this text.
      </p>

      <h2>WHAT THE SITE COLLECTS</h2>
      <ul>
        <li>A public {registrationMode === 'solana' ? 'Solana wallet' : 'Ethereum'} address, if you submit one for Founders 50.</li>
        <li>An X username, and an optional link to an X post.</li>
        <li>A Cloudflare Turnstile result used to reject automated registration.</li>
        <li>A hashed network address used only to rate-limit registration. The raw address is not stored in the giveaway record.</li>
        <li>An administrator's sign-in identity when that person uses the private admin screen.</li>
      </ul>

      <h2>WHAT STAYS PRIVATE</h2>
      <p>
        Do not submit a private key, a recovery phrase, or a payment.
        Private admin notes are not shown on the public tracker. The public
        tracker shows a slot number, the wallet address recorded for that
        entry, and verification labels. It does not show an X handle or
        an email.
      </p>

      <h2>WHO PROCESSES IT</h2>
      <p>
        The site is hosted through Cloudflare. Registration and the admin
        record are stored in the project's Supabase database. Turnstile is
        checked with Cloudflare. The site does not sell this information and
        does not ask you to connect a wallet.
      </p>

      <h2>HOW LONG IT IS KEPT</h2>
      <p>
        Founders 50 entries are kept for the campaign and its claim window.
        An administrator can remove an entry. The admin audit log is
        append-only and is not available to ordinary visitors.
      </p>

      <p>
        Questions can go through the official Discord or @TST_COINS. The
        campaign rules are in the <Link className="inline-link" to="/terms">terms</Link>.
      </p>
    </>
  )
}
