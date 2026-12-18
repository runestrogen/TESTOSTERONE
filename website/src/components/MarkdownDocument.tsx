import type { ReactNode } from "react"

type Block =
  | { type: "heading"; level: 1 | 2 | 3; text: string }
  | { type: "paragraph"; text: string }
  | { type: "quote"; text: string }
  | { type: "rule" }
  | { type: "list"; ordered: boolean; items: string[] }
  | { type: "table"; headers: string[]; rows: string[][] }

function inline(text: string): ReactNode[] {
  const nodes: ReactNode[] = []
  const pattern = /(`[^`]+`|\*\*[^*]+\*\*|\[[^\]]+\]\(https?:\/\/[^)\s]+\)|\*[^*]+\*)/g
  let last = 0
  let match: RegExpExecArray | null

  while ((match = pattern.exec(text)) !== null) {
    if (match.index > last) nodes.push(text.slice(last, match.index))
    const token = match[0]

    if (token.startsWith("`")) {
      nodes.push(<code key={match.index}>{token.slice(1, -1)}</code>)
    } else if (token.startsWith("**")) {
      nodes.push(<strong key={match.index}>{token.slice(2, -2)}</strong>)
    } else if (token.startsWith("*")) {
      nodes.push(<em key={match.index}>{token.slice(1, -1)}</em>)
    } else {
      const link = token.match(/^\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)$/)
      if (link) {
        nodes.push(
          <a key={match.index} href={link[2]} target="_blank" rel="noopener noreferrer">
            {link[1]}
          </a>,
        )
      }
    }

    last = match.index + token.length
  }

  if (last < text.length) nodes.push(text.slice(last))
  return nodes
}

function headingId(text: string): string {
  return text
    .toLowerCase()
    .replace(/[`*]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
}

function cells(line: string): string[] {
  return line.trim().replace(/^\|/, "").replace(/\|$/, "").split("|").map((cell) => cell.trim())
}

function parseMarkdown(source: string): Block[] {
  const lines = source.replace(/\r\n/g, "\n").split("\n")
  const blocks: Block[] = []
  let index = 0

  while (index < lines.length) {
    const line = lines[index]
    const trimmed = line.trim()

    if (!trimmed) {
      index += 1
      continue
    }

    if (/^---+$/.test(trimmed)) {
      blocks.push({ type: "rule" })
      index += 1
      continue
    }

    const heading = trimmed.match(/^(#{1,3})\s+(.+)$/)
    if (heading) {
      blocks.push({
        type: "heading",
        level: heading[1].length as 1 | 2 | 3,
        text: heading[2],
      })
      index += 1
      continue
    }

    if (trimmed.startsWith(">")) {
      const quote: string[] = []
      while (index < lines.length && lines[index].trim().startsWith(">")) {
        quote.push(lines[index].trim().replace(/^>\s?/, ""))
        index += 1
      }
      blocks.push({ type: "quote", text: quote.join(" ") })
      continue
    }

    if (trimmed.startsWith("|")) {
      const tableLines: string[] = []
      while (index < lines.length && lines[index].trim().startsWith("|")) {
        tableLines.push(lines[index].trim())
        index += 1
      }
      const headers = cells(tableLines[0] ?? "")
      const rows = tableLines
        .slice(1)
        .filter((row) => !/^\|?\s*:?-{3,}/.test(row))
        .map(cells)
      blocks.push({ type: "table", headers, rows })
      continue
    }

    if (/^[-*]\s+/.test(trimmed) || /^\d+\.\s+/.test(trimmed)) {
      const ordered = /^\d+\.\s+/.test(trimmed)
      const items: string[] = []
      while (index < lines.length) {
        const item = lines[index].trim()
        if (!(/^[-*]\s+/.test(item) || /^\d+\.\s+/.test(item))) break
        items.push(item.replace(/^([-*]|\d+\.)\s+/, ""))
        index += 1
      }
      blocks.push({ type: "list", ordered, items })
      continue
    }

    const paragraph: string[] = []
    while (
      index < lines.length &&
      lines[index].trim() &&
      !lines[index].trim().startsWith("#") &&
      !lines[index].trim().startsWith("|") &&
      !lines[index].trim().startsWith(">") &&
      !/^---+$/.test(lines[index].trim()) &&
      !/^[-*]\s+/.test(lines[index].trim()) &&
      !/^\d+\.\s+/.test(lines[index].trim())
    ) {
      paragraph.push(lines[index].trim())
      index += 1
    }
    blocks.push({ type: "paragraph", text: paragraph.join(" ") })
  }

  return blocks
}

export default function MarkdownDocument({ source }: { source: string }) {
  return (
    <div className="markdown-document">
      {parseMarkdown(source).map((block, index) => {
        if (block.type === "heading" && block.level === 1) {
          return <h1 key={index}>{inline(block.text)}</h1>
        }
        if (block.type === "heading" && block.level === 2) {
          return <h2 id={headingId(block.text)} key={index}>{inline(block.text)}</h2>
        }
        if (block.type === "heading") {
          return <h3 key={index}>{inline(block.text)}</h3>
        }
        if (block.type === "quote") {
          return <blockquote key={index}>{inline(block.text)}</blockquote>
        }
        if (block.type === "rule") return <hr key={index} />
        if (block.type === "list" && block.ordered) {
          return (
            <ol key={index}>
              {block.items.map((item) => <li key={item}>{inline(item)}</li>)}
            </ol>
          )
        }
        if (block.type === "list") {
          return (
            <ul key={index}>
              {block.items.map((item) => <li key={item}>{inline(item)}</li>)}
            </ul>
          )
        }
        if (block.type === "table") {
          return (
            <div className="allocation-table-wrap" key={index}>
              <table className="allocation-table">
                <thead>
                  <tr>
                    {block.headers.map((header) => <th key={header}>{inline(header)}</th>)}
                  </tr>
                </thead>
                <tbody>
                  {block.rows.map((row) => (
                    <tr key={row.join("|")}>
                      {row.map((cell) => <td key={cell}>{inline(cell)}</td>)}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )
        }
        return <p key={index}>{inline(block.text)}</p>
      })}
    </div>
  )
}
