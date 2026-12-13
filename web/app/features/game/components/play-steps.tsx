import { LENGTHS, TARGET } from "@ghostfleet/game"
import { Crosshair, LockKeyhole, Ship, Users } from "lucide-react"

export function PlaySteps() {
  return (
    <ol className="instructions">
      <li>
        <LockKeyhole />
        <div>
          <strong>1. Connect your wallet</strong>
          Choose a funded Sepolia wallet and switch to Sepolia.
        </div>
      </li>
      <li>
        <Users />
        <div>
          <strong>2. Create or join a match</strong>Host a match and share the link, or open a friend’s
          match ID. Enter your friend’s wallet address to reserve their seat.
        </div>
      </li>
      <li>
        <Ship />
        <div>
          <strong>3. Hide your fleet</strong>Place ships of{" "}
          {new Intl.ListFormat("en").format(LENGTHS.map(String))} cells horizontally or vertically. Ships
          can touch but cannot overlap. Encrypt and submit your fleet.
        </div>
      </li>
      <li>
        <Crosshair />
        <div>
          <strong>4. Take turns and win</strong>The host fires first. Pick an untried cell. Your session
          requests a proof and the contract verifies the result. Hit all {TARGET} enemy cells to win.
        </div>
      </li>
    </ol>
  )
}
