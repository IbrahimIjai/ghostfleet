import { LENGTHS, SIZE, TARGET } from "@ghostfleet/game"
import { ArrowRight, BookOpen, Crosshair, Grid3X3, LockKeyhole, Ship, Users } from "lucide-react"
import { Link } from "react-router"
import { Button, buttonVariants } from "~/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "~/components/ui/dialog"

function Rules() {
  return (
    <Dialog>
      <DialogTrigger render={<Button variant="outline" size="lg" />}>
        <BookOpen data-icon="inline-start" /> How to play
      </DialogTrigger>
      <DialogContent className="max-h-[90svh] overflow-y-auto p-6">
        <DialogHeader>
          <DialogTitle className="text-2xl font-bold">How to play</DialogTitle>
          <DialogDescription>Two players, one wallet each on Ethereum Sepolia.</DialogDescription>
        </DialogHeader>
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
              match ID. Enter your friend’s
              wallet address to reserve their seat.
            </div>
          </li>
          <li>
            <Ship />
            <div>
              <strong>3. Hide your fleet</strong>Place ships of{" "}
              {new Intl.ListFormat("en").format(LENGTHS.map(String))} cells horizontally or vertically.
              Ships can touch but cannot overlap. Encrypt and submit your fleet.
            </div>
          </li>
          <li>
            <Crosshair />
            <div>
              <strong>4. Take turns and win</strong>The host fires first. Pick an untried cell, then settle the
              result with a verified proof. Hit all {TARGET} enemy cells to win.
            </div>
          </li>
        </ol>
        <DialogDescription>
          Shots and results are public. Unattacked positions stay encrypted, though players can infer
          them from earlier shots.
        </DialogDescription>
      </DialogContent>
    </Dialog>
  )
}

export default function Home() {
  return (
    <main className="landing">
      <section className="seascape" aria-labelledby="title">
        <div className="shell">
          <div className="headline">
            <p className="eyebrow">
              <span aria-hidden="true" />
              Confidential naval warfare
            </p>
            <h1 id="title">
              Ghost<span>Fleet</span>
            </h1>
            <p className="summary">
              Hide your fleet. Hunt down your rival. Every shot is verified onchain without revealing
              your board.
            </p>
            <div className="hero-actions">
              <Link to="/lobby" className={buttonVariants({ size: "lg" })}>
                Enter lobby <ArrowRight data-icon="inline-end" />
              </Link>
              <Rules />
            </div>
          </div>
        </div>
      </section>
      <footer className="readout">
        <div className="shell">
          <ul aria-label="Match format">
            <li>
              <Users />2 players
            </li>
            <li>
              <Grid3X3 />
              {SIZE} × {SIZE} grid
            </li>
            <li>
              <Ship />
              {LENGTHS.length} ships
            </li>
          </ul>
          <div className="protocol">
            <span>
              <LockKeyhole />
              Encrypted by <strong>Zama</strong>
            </span>
            <span>
              <i aria-hidden="true" />
              Sepolia testnet
            </span>
          </div>
        </div>
      </footer>
    </main>
  )
}
