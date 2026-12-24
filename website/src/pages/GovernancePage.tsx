import { Link } from "react-router-dom"

export default function GovernancePage() {
  return (
    <>
      <p className="eyebrow">AFTER LAUNCH</p>
      <h1>
        COMMUNITY <span>GOVERNANCE.</span>
      </h1>
      <p>
        This page is the public design for the Community Treasury and the
        quarterly board. Nothing here is open. NORTHSOL COLLECTIVE has not
        recorded a proposal, a vote, or a treasury payment. The TST contract
        address is not published yet, so no on-chain check can run.
      </p>

      <h2>TREASURY TRACKER. PLANNED</h2>
      <p>
        The Community Treasury is 10,000,000 TST, with a spending cap of
        2,000,000 TST per year. It is initially stewarded by NORTHSOL
        COLLECTIVE, then intended to move to a quarterly elected board. The
        wallet address will be added on launch day. Until then this tracker
        stays empty.
      </p>
      <div className="allocation-table-wrap">
        <table className="allocation-table">
          <caption>No Community Treasury proposals have been recorded.</caption>
          <thead>
            <tr>
              <th scope="col">Proposal</th>
              <th scope="col">Amount</th>
              <th scope="col">Status</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>None recorded</td>
              <td>0 TST</td>
              <td>Not active</td>
            </tr>
          </tbody>
        </table>
      </div>

      <h2>BOARD ELIGIBILITY. PLANNED</h2>
      <p>
        The published rule, still being designed in its details, is a
        one-month patience check. A wallet that holds any TST balance for at
        least one month would be eligible to nominate a candidate, stand for
        the board, or submit a treasury proposal. The amount does not matter.
        The check is meant to be read-only: tokens stay in the holder&apos;s
        wallet, with no lock and no stake.
      </p>
      <p>
        A gasless ballot is the intended way to vote, so a holder would sign
        a message instead of paying a network fee. No ballot is open, and
        this site does not collect votes. Board size, term limits, and the
        exact signature format will be published for review before the first
        election. A board seat is not equity in a company.
      </p>

      <h2>OPTIONAL PERKS. PROPOSAL</h2>
      <p>
        Discord role checks, member spotlights, holder-access goods, and
        community-impact tracking are future possibilities. They would use a
        read-only wallet check, and only if the community later votes for
        them. None of them are live. The project does not ask anyone to
        connect a wallet or pay a fee for access.
      </p>
      <p>
        The allocation record is on the{" "}
        <Link className="inline-link" to="/allocation">allocation page</Link>.
        The full design is in the{" "}
        <Link className="inline-link" to="/whitepaper">whitepaper</Link>.
      </p>
    </>
  )
}
