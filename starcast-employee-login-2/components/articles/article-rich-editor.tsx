"use client"

import React, { useRef, useState, useMemo } from "react"
import {
  Bold,
  Italic,
  Heading2,
  Heading3,
  Quote,
  List,
  ListOrdered,
  Link2,
  Minus,
  Highlighter,
  Eye,
  PenLine,
  Columns2,
  Maximize2,
  Minimize2,
} from "lucide-react"
import { ArticleBodyRenderer } from "./article-body-renderer"

interface ArticleRichEditorProps {
  id?: string
  value: string
  onChange: (value: string) => void
  onPaste?: (e: React.ClipboardEvent<HTMLTextAreaElement>) => void
  placeholder?: string
  minHeightClass?: string
}

export function ArticleRichEditor({
  id = "article-content",
  value,
  onChange,
  onPaste,
  placeholder = "Write your story here... Use the toolbar above for headings, bold, quotes, lists, and links.",
  minHeightClass = "min-h-[340px]",
}: ArticleRichEditorProps) {
  const textareaRef = useRef<HTMLTextAreaElement | null>(null)
  const [mode, setMode] = useState<"write" | "preview" | "split">("write")
  const [expanded, setExpanded] = useState(false)

  const stats = useMemo(() => {
    const trimmed = value.trim()
    const words = trimmed ? trimmed.split(/\s+/).length : 0
    const chars = value.length
    const readMinutes = Math.max(1, Math.ceil(words / 200))
    return { words, chars, readMinutes }
  }, [value])

  function applyWrap(prefix: string, suffix: string, fallbackText: string) {
    const el = textareaRef.current
    if (!el) {
      onChange(`${value}${prefix}${fallbackText}${suffix}`)
      return
    }
    const start = el.selectionStart
    const end = el.selectionEnd
    const selected = value.slice(start, end) || fallbackText
    const next = `${value.slice(0, start)}${prefix}${selected}${suffix}${value.slice(end)}`
    onChange(next)
    requestAnimationFrame(() => {
      el.focus()
      const cursorStart = start + prefix.length
      const cursorEnd = cursorStart + selected.length
      el.setSelectionRange(cursorStart, cursorEnd)
    })
  }

  function applyLinePrefix(prefix: string, fallbackText: string) {
    const el = textareaRef.current
    if (!el) {
      onChange(`${value}${value.endsWith("\n") || !value ? "" : "\n"}${prefix}${fallbackText}`)
      return
    }
    const start = el.selectionStart
    const end = el.selectionEnd
    const selected = value.slice(start, end)
    const needsLeadingNewline = start > 0 && value[start - 1] !== "\n"
    const blockText = selected
      ? selected
          .split("\n")
          .map((line) => (line.trim() ? `${prefix}${line}` : line))
          .join("\n")
      : `${prefix}${fallbackText}`

    const inserted = `${needsLeadingNewline ? "\n" : ""}${blockText}`
    const next = `${value.slice(0, start)}${inserted}${value.slice(end)}`
    onChange(next)
    requestAnimationFrame(() => {
      el.focus()
      const pos = start + inserted.length
      el.setSelectionRange(pos, pos)
    })
  }

  function handleInsertLink() {
    const el = textareaRef.current
    const start = el ? el.selectionStart : value.length
    const end = el ? el.selectionEnd : value.length
    const selected = value.slice(start, end) || "link text"
    const rawUrl = typeof window !== "undefined" ? window.prompt("Enter link URL (https://...):", "https://") : null
    if (!rawUrl || !rawUrl.trim()) return
    let cleanUrl = rawUrl.trim()
    if (!/^https?:\/\//i.test(cleanUrl)) {
      cleanUrl = `https://${cleanUrl}`
    }
    const snippet = `[${selected}](${cleanUrl})`
    const next = `${value.slice(0, start)}${snippet}${value.slice(end)}`
    onChange(next)
    requestAnimationFrame(() => {
      el?.focus()
    })
  }

  function handleInsertDivider() {
    const el = textareaRef.current
    const start = el ? el.selectionStart : value.length
    const end = el ? el.selectionEnd : value.length
    const snippet = `${start > 0 && value[start - 1] !== "\n" ? "\n\n" : "\n"}---\n\n`
    onChange(`${value.slice(0, start)}${snippet}${value.slice(end)}`)
    requestAnimationFrame(() => {
      el?.focus()
    })
  }

  function handleKeyDown(e: React.KeyboardEvent<HTMLTextAreaElement>) {
    if (e.ctrlKey || e.metaKey) {
      const k = e.key.toLowerCase()
      if (k === "b") {
        e.preventDefault()
        applyWrap("**", "**", "bold text")
      } else if (k === "i") {
        e.preventDefault()
        applyWrap("*", "*", "italic text")
      } else if (k === "k") {
        e.preventDefault()
        handleInsertLink()
      }
    }
  }

  const toolBtn =
    "inline-flex items-center justify-center h-8 w-8 rounded-lg text-[#cbd5f5] hover:text-white hover:bg-[#22b573]/20 hover:border-[#22b573]/40 border border-transparent transition-colors cursor-pointer"

  return (
    <div className="rounded-2xl border border-white/[0.12] bg-[#050522] overflow-hidden shadow-inner focus-within:border-[#22b573]/60 transition-colors">
      {/* Top Formatting & View Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 border-b border-white/[0.08] bg-[#0a0d2c]">
        {/* Formatting buttons */}
        <div className="flex flex-wrap items-center gap-0.5">
          <button
            type="button"
            title="Heading 2"
            onClick={() => applyLinePrefix("## ", "Section Heading")}
            className={toolBtn}
          >
            <Heading2 className="w-4 h-4" />
          </button>
          <button
            type="button"
            title="Subheading (H3)"
            onClick={() => applyLinePrefix("### ", "Subheading")}
            className={toolBtn}
          >
            <Heading3 className="w-4 h-4" />
          </button>

          <span className="mx-1 h-4 w-px bg-white/[0.1]" />

          <button
            type="button"
            title="Bold (Ctrl+B)"
            onClick={() => applyWrap("**", "**", "bold text")}
            className={toolBtn}
          >
            <Bold className="w-4 h-4" />
          </button>
          <button
            type="button"
            title="Italic (Ctrl+I)"
            onClick={() => applyWrap("*", "*", "italic text")}
            className={toolBtn}
          >
            <Italic className="w-4 h-4" />
          </button>
          <button
            type="button"
            title="Highlight"
            onClick={() => applyWrap("==", "==", "highlighted text")}
            className={toolBtn}
          >
            <Highlighter className="w-4 h-4" />
          </button>

          <span className="mx-1 h-4 w-px bg-white/[0.1]" />

          <button
            type="button"
            title="Pull Quote"
            onClick={() => applyLinePrefix("> ", "Quoted passage...")}
            className={toolBtn}
          >
            <Quote className="w-4 h-4" />
          </button>
          <button
            type="button"
            title="Bullet List"
            onClick={() => applyLinePrefix("- ", "List item")}
            className={toolBtn}
          >
            <List className="w-4 h-4" />
          </button>
          <button
            type="button"
            title="Numbered List"
            onClick={() => applyLinePrefix("1. ", "First item")}
            className={toolBtn}
          >
            <ListOrdered className="w-4 h-4" />
          </button>
          <button
            type="button"
            title="Insert Link (Ctrl+K)"
            onClick={handleInsertLink}
            className={toolBtn}
          >
            <Link2 className="w-4 h-4" />
          </button>
          <button
            type="button"
            title="Section Divider"
            onClick={handleInsertDivider}
            className={toolBtn}
          >
            <Minus className="w-4 h-4" />
          </button>
        </div>

        {/* Mode Switcher + Expand */}
        <div className="flex items-center gap-1">
          <div className="inline-flex rounded-lg border border-white/[0.09] bg-[#05051f] p-0.5">
            <button
              type="button"
              onClick={() => setMode("write")}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-bold transition-colors cursor-pointer ${
                mode === "write"
                  ? "bg-[#22b573] text-[#05051f]"
                  : "text-[#9a9fc4] hover:text-white"
              }`}
            >
              <PenLine className="w-3 h-3" /> Write
            </button>
            <button
              type="button"
              onClick={() => setMode("split")}
              className={`hidden sm:inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-bold transition-colors cursor-pointer ${
                mode === "split"
                  ? "bg-[#22b573] text-[#05051f]"
                  : "text-[#9a9fc4] hover:text-white"
              }`}
            >
              <Columns2 className="w-3 h-3" /> Split
            </button>
            <button
              type="button"
              onClick={() => setMode("preview")}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-bold transition-colors cursor-pointer ${
                mode === "preview"
                  ? "bg-[#22b573] text-[#05051f]"
                  : "text-[#9a9fc4] hover:text-white"
              }`}
            >
              <Eye className="w-3 h-3" /> Preview
            </button>
          </div>

          <button
            type="button"
            title={expanded ? "Compact Height" : "Expand Writing Area"}
            onClick={() => setExpanded((e) => !e)}
            className={toolBtn}
          >
            {expanded ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
          </button>
        </div>
      </div>

      {/* Writing / Preview Body */}
      <div
        className={`grid ${mode === "split" ? "grid-cols-1 sm:grid-cols-2 divide-y sm:divide-y-0 sm:divide-x divide-white/[0.08]" : "grid-cols-1"}`}
      >
        {(mode === "write" || mode === "split") && (
          <textarea
            ref={textareaRef}
            id={id}
            value={value}
            onChange={(e) => onChange(e.target.value)}
            onPaste={onPaste}
            onKeyDown={handleKeyDown}
            placeholder={placeholder}
            className={`w-full bg-transparent px-4 py-4 text-[15px] text-[#f5f7ff] placeholder:text-[#6e749e] leading-7 focus:outline-none resize-y ${
              expanded ? "min-h-[540px]" : minHeightClass
            }`}
          />
        )}

        {(mode === "preview" || mode === "split") && (
          <div
            className={`px-5 py-4 overflow-y-auto bg-[#070728]/70 ${
              expanded ? "min-h-[540px] max-h-[540px]" : `${minHeightClass} max-h-[420px]`
            }`}
          >
            <ArticleBodyRenderer content={value} />
          </div>
        )}
      </div>

      {/* Bottom Status Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2 border-t border-white/[0.08] bg-[#080a26] text-[11px] text-[#9a9fc4]">
        <span>
          Shortcuts: <strong className="text-[#cbd5f5]">Ctrl+B</strong> bold &bull;{" "}
          <strong className="text-[#cbd5f5]">Ctrl+I</strong> italic &bull;{" "}
          <strong className="text-[#cbd5f5]">Ctrl+K</strong> link
        </span>
        <span className="font-mono text-[#34d399]">
          {stats.words.toLocaleString()} {stats.words === 1 ? "word" : "words"} &bull; ~{stats.readMinutes} min read
        </span>
      </div>
    </div>
  )
}
