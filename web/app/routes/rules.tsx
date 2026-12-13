import { Link } from "react-router"
import { buttonVariants } from "~/components/ui/button"
import { PlaySteps } from "~/features/game/components/play-steps"

export default function Rules() {
  return (
    <main className="page">
      <p className="eyebrow">GhostFleet · Field guide</p>
      <h1>How to play</h1>
      <section className="panel">
        <h2>Win the duel</h2>
        <PlaySteps />
      </section>
      <div className="panels my-6">
        <section className="panel">
          <h2>What stays private</h2>
          <p>
            Your browser encrypts each ship’s position and direction. GhostFleet checks the layout and
            computes hits on the encrypted board. Use Reveal my fleet to sign for access to your own
            board.
          </p>
          <p className="mt-4">
            Player addresses, invitations, shots and verified results are public. A hit reveals one
            occupied cell. Other positions can sometimes be inferred.
          </p>
        </section>
        <section className="panel">
          <h2>When the clock runs out</h2>
          <p>
            Joining, placement and each turn have separate 30-minute limits. An expired turn lets the
            waiting player claim victory. An expired invitation or placement can be cancelled.
          </p>
          <p className="mt-4">
            While a shot is pending, either player can submit its proof. After 60 minutes without a
            result, the match can be cancelled without a winner.
          </p>
        </section>
      </div>
      <section className="panel mb-6">
        <h2>Keep your session open</h2>
        <p>
          Direct play requires an approval for each transaction. Where enabled, player wallet setup
          deposits 0.00001 Sepolia ETH for gas, plus network fees. Your session can submit moves and
          proofs across matches for up to two hours. Refreshing clears its key. Reconnect to play
          manually or renew with another deposit. Choose Stop &amp; refund to revoke the session and
          return unused gas.
        </p>
      </section>
      <Link className={buttonVariants({ size: "lg" })} to="/lobby">
        Enter lobby
      </Link>
    </main>
  )
}
