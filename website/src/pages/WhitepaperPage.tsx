import { useEffect, useState } from "react"
import MarkdownDocument from "../components/MarkdownDocument"

export default function WhitepaperPage() {
  const [source, setSource] = useState("")
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    let active = true

    fetch("/documents/TST-WHITEPAPER-v1.0.md")
      .then((response) => {
        if (!response.ok) throw new Error("missing")
        return response.text()
      })
      .then((text) => {
        if (active) setSource(text)
      })
      .catch(() => {
        if (active) setFailed(true)
      })

    return () => {
      active = false
    }
  }, [])

  return (
    <>
      <p className="eyebrow">THE DOCUMENTATION</p>
      <h1>
        WHITE<span>PAPER.</span>
      </h1>
      <p>
        Version 1.0, dated December 17, 2026. Published by NORTHSOL COLLECTIVE
        for the planned January 2027 Ethereum launch. The text below is the
        whitepaper file, not a summary.
      </p>
      <p className="document-actions">
        <a className="gold-button" href="/documents/TST-WHITEPAPER-v1.0.pdf" download>
          DOWNLOAD PDF
        </a>
        <a className="text-button" href="/documents/TST-WHITEPAPER-v1.0.md" download>
          DOWNLOAD MARKDOWN
        </a>
      </p>
      {failed && (
        <p className="tracker-error">The whitepaper text could not be loaded. The PDF download is still available.</p>
      )}
      {source && (
        <nav className="whitepaper-toc" aria-label="Whitepaper sections">
          {source
            .split("\n")
            .map((line) => line.trim().match(/^##\s+(.+)$/))
            .filter((match): match is RegExpMatchArray => match !== null)
            .map((match) => {
              const title = match[1].replace(/[`*]/g, "")
              const id = title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "")
              return <a key={id} href={`#${id}`}>{title}</a>
            })}
        </nav>
      )}
      {source && <MarkdownDocument source={source} />}
    </>
  )
}
