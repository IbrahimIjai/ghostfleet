import { redirectDocument } from "react-router"

const pitchUrl = "https://youtu.be/ApOtH-sQLG0"

export function clientLoader() {
  return redirectDocument(pitchUrl)
}

export default function Pitch() {
  return (
    <main className="page">
      <h1>GhostFleet pitch</h1>
      <a className="inline-link" href={pitchUrl}>
        Watch on YouTube
      </a>
    </main>
  )
}
