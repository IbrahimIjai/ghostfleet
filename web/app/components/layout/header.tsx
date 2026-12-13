import { Moon, Sun } from "lucide-react"
import { useState } from "react"
import { Link } from "react-router"
import { Button } from "~/components/ui/button"
import { WalletButton } from "~/features/wallet/wallet"

export function Header() {
  const [dark, setDark] = useState(
    () => typeof document === "undefined" || document.documentElement.classList.contains("dark"),
  )

  function toggleTheme() {
    const next = !dark
    document.documentElement.classList.toggle("dark", next)
    setDark(next)
    try {
      localStorage.setItem("ghostfleet-theme", next ? "dark" : "light")
    } catch {
      return
    }
  }

  const label = dark ? "Switch to light mode" : "Switch to dark mode"
  return (
    <header className="masthead">
      <div className="shell">
        <Link to="/" className="brand" aria-label="GhostFleet home">
          <span aria-hidden="true" /> GhostFleet
        </Link>
        <div className="utilities">
          <Button variant="ghost" size="icon-lg" onClick={toggleTheme} aria-label={label} title={label}>
            {dark ? <Sun /> : <Moon />}
          </Button>
          <WalletButton />
        </div>
      </div>
    </header>
  )
}
