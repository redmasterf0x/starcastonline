"use client"

import React from "react"

interface ArticleBodyRendererProps {
  content: string
  className?: string
}

function renderInlineFormatting(text: string): React.ReactNode[] {
  // Matches: [label](https://...), **bold**, ==highlight==, *italic*
  const tokenRegex =
    /(\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)|\*\*([^*]+)\*\*|==([^=]+)==|\*([^*]+)\*)/g
  const nodes: React.ReactNode[] = []
  let lastIndex = 0
  let match: RegExpExecArray | null
  let keyIdx = 0

  while ((match = tokenRegex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      nodes.push(text.slice(lastIndex, match.index))
    }

    if (match[2] && match[3]) {
      nodes.push(
        <a
          key={`lnk-${keyIdx++}`}
          href={match[3]}
          target="_blank"
          rel="noopener noreferrer"
          className="text-[#34d399] underline decoration-[#22b573]/60 underline-offset-4 hover:text-[#6ee7b7] transition-colors font-medium"
        >
          {match[2]}
        </a>
      )
    } else if (match[4]) {
      nodes.push(
        <strong key={`b-${keyIdx++}`} className="font-extrabold text-white">
          {match[4]}
        </strong>
      )
    } else if (match[5]) {
      nodes.push(
        <mark
          key={`hl-${keyIdx++}`}
          className="rounded px-1.5 py-0.5 bg-[#22b573]/25 text-[#d1fae5] font-medium"
        >
          {match[5]}
        </mark>
      )
    } else if (match[6]) {
      nodes.push(
        <em key={`i-${keyIdx++}`} className="italic text-[#e2e8f0]">
          {match[6]}
        </em>
      )
    }

    lastIndex = tokenRegex.lastIndex
  }

  if (lastIndex < text.length) {
    nodes.push(text.slice(lastIndex))
  }

  return nodes.length > 0 ? nodes : [text]
}

export function ArticleBodyRenderer({ content, className = "" }: ArticleBodyRendererProps) {
  if (!content?.trim()) {
    return (
      <p className="text-sm italic text-[#9a9fc4]">
        Start writing your article to see the live editorial preview here...
      </p>
    )
  }

  const lines = content.replace(/\r\n/g, "\n").split("\n")
  const blocks: React.ReactNode[] = []
  let i = 0
  let blockKey = 0

  while (i < lines.length) {
    const rawLine = lines[i]
    const trimmed = rawLine.trim()

    if (!trimmed) {
      i++
      continue
    }

    // Horizontal divider
    if (/^(-{3,}|\*{3,}|_{3,})$/.test(trimmed)) {
      blocks.push(
        <hr
          key={`hr-${blockKey++}`}
          className="my-7 border-0 h-px bg-gradient-to-r from-transparent via-[#22b573]/50 to-transparent"
        />
      )
      i++
      continue
    }

    // H2 Heading
    if (trimmed.startsWith("## ")) {
      blocks.push(
        <h2
          key={`h2-${blockKey++}`}
          className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight mt-8 mb-3"
        >
          {renderInlineFormatting(trimmed.slice(3).trim())}
        </h2>
      )
      i++
      continue
    }

    // H3 Subheading
    if (trimmed.startsWith("### ")) {
      blocks.push(
        <h3
          key={`h3-${blockKey++}`}
          className="text-xl sm:text-2xl font-bold text-[#d1fae5] tracking-tight mt-6 mb-2.5"
        >
          {renderInlineFormatting(trimmed.slice(4).trim())}
        </h3>
      )
      i++
      continue
    }

    // Blockquote / Pull Quote (group consecutive > lines)
    if (trimmed.startsWith("> ")) {
      const quoteLines: string[] = []
      while (i < lines.length && lines[i].trim().startsWith("> ")) {
        quoteLines.push(lines[i].trim().slice(2))
        i++
      }
      blocks.push(
        <blockquote
          key={`q-${blockKey++}`}
          className="my-6 rounded-r-2xl border-l-4 border-[#22b573] bg-[#22b573]/10 px-5 py-4 text-base sm:text-lg italic text-[#e2e8f0] leading-relaxed"
        >
          {quoteLines.map((ql, idx) => (
            <p key={idx} className={idx > 0 ? "mt-2" : ""}>
              {renderInlineFormatting(ql)}
            </p>
          ))}
        </blockquote>
      )
      continue
    }

    // Unordered bullet list
    if (/^[-*•]\s+/.test(trimmed)) {
      const items: string[] = []
      while (i < lines.length && /^[-*•]\s+/.test(lines[i].trim())) {
        items.push(lines[i].trim().replace(/^[-*•]\s+/, ""))
        i++
      }
      blocks.push(
        <ul
          key={`ul-${blockKey++}`}
          className="my-4 space-y-2 pl-6 list-disc marker:text-[#34d399] text-[#dbe0fb] text-base sm:text-[17px] leading-relaxed"
        >
          {items.map((item, idx) => (
            <li key={idx}>{renderInlineFormatting(item)}</li>
          ))}
        </ul>
      )
      continue
    }

    // Ordered numbered list
    if (/^\d+\.\s+/.test(trimmed)) {
      const items: string[] = []
      while (i < lines.length && /^\d+\.\s+/.test(lines[i].trim())) {
        items.push(lines[i].trim().replace(/^\d+\.\s+/, ""))
        i++
      }
      blocks.push(
        <ol
          key={`ol-${blockKey++}`}
          className="my-4 space-y-2 pl-6 list-decimal marker:text-[#34d399] marker:font-bold text-[#dbe0fb] text-base sm:text-[17px] leading-relaxed"
        >
          {items.map((item, idx) => (
            <li key={idx}>{renderInlineFormatting(item)}</li>
          ))}
        </ol>
      )
      continue
    }

    // Regular paragraph (group consecutive non-empty plain lines)
    const paraLines: string[] = []
    while (
      i < lines.length &&
      lines[i].trim() !== "" &&
      !lines[i].trim().startsWith("## ") &&
      !lines[i].trim().startsWith("### ") &&
      !lines[i].trim().startsWith("> ") &&
      !/^[-*•]\s+/.test(lines[i].trim()) &&
      !/^\d+\.\s+/.test(lines[i].trim()) &&
      !/^(-{3,}|\*{3,}|_{3,})$/.test(lines[i].trim())
    ) {
      paraLines.push(lines[i])
      i++
    }

    blocks.push(
      <p
        key={`p-${blockKey++}`}
        className="my-4 text-base sm:text-[17px] text-[#e6eafd] leading-8 whitespace-pre-wrap"
      >
        {paraLines.map((pl, idx) => (
          <React.Fragment key={idx}>
            {idx > 0 && <br />}
            {renderInlineFormatting(pl)}
          </React.Fragment>
        ))}
      </p>
    )
  }

  return <div className={`space-y-1 ${className}`}>{blocks}</div>
}
