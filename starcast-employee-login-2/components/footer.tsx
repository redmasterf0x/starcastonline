"use client"

import Link from "next/link"
import { Facebook, Instagram, Music2, ShoppingBag, Twitch, Youtube } from "lucide-react"
import { brandAssets } from "@/lib/brand-assets"
import { useInsideAppShell } from "@/components/navigation/app-shell"

const socialLinks = [
  { name: "YouTube", url: "https://www.youtube.com/@StarCastLiveMedia", icon: Youtube, external: true },
  { name: "Facebook", url: "https://www.facebook.com/profile.php?id=61579680989260", icon: Facebook, external: true },
  { name: "TikTok", url: "https://www.tiktok.com/@starcast.live", icon: Music2, external: true },
  { name: "Instagram", url: "https://www.instagram.com/starcast.live.media/", icon: Instagram, external: true },
  { name: "Twitch", url: "https://www.twitch.tv/tomediaandbeyond", icon: Twitch, external: true },
  { name: "Shop", url: "/merch", icon: ShoppingBag, external: false },
]

const footerColumns = [
  {
    title: "Network",
    links: [
      { label: "Watch Shows", href: "/watch" },
      { label: "Articles", href: "/articles" },
      { label: "Music Catalog", href: "/music" },
      { label: "The DECK", href: "/community" },
    ],
  },
  {
    title: "Tickets & Shop",
    links: [
      { label: "Top City Tickets", href: "/tickets" },
      { label: "Seller Central", href: "/tickets/seller-central" },
      { label: "StarCast Merch", href: "/merch" },
      { label: "Sponsor StarCast", href: "/sponsors" },
    ],
  },
  {
    title: "Info & Legal",
    links: [
      { label: "About & Info", href: "/information" },
      { label: "Legal Hub", href: "/legal" },
      { label: "Terms & Conditions", href: "/terms" },
      { label: "Privacy & Returns", href: "/privacy" },
      { label: "Return Policy", href: "/return-policy" },
      { label: "Music Agreement", href: "/music/agreement" },
    ],
  },
]

interface FooterProps {
  isTopLevel?: boolean
}

export function Footer({ isTopLevel = false }: FooterProps = {}) {
  const isInsideShell = useInsideAppShell()

  if (!isTopLevel && isInsideShell) {
    return null
  }

  return (
    <footer className="print:hidden mt-auto border-t border-white/[0.08] bg-[#040417]/90 backdrop-blur-xl">
      <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6">
        <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
          {/* Brand Column */}
          <div className="lg:col-span-5 space-y-4">
            <div className="flex items-center gap-3.5">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={brandAssets.capstone.white || "/placeholder.svg"}
                alt=""
                className="h-14 w-14 object-contain"
              />
              <div className="flex flex-col gap-1.5">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={brandAssets.logotype.horizontalWhite || "/placeholder.svg"}
                  alt="Starcast Media"
                  className="h-6 w-auto object-contain object-left"
                />
                <p className="text-xs sm:text-sm text-[#9a9fc4]">
                  Independent shows, local music, live tickets &amp; community from Topeka, KS.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap gap-2 pt-1">
              {socialLinks.map(({ name, url, icon: Icon, external }) =>
                external ? (
                  <a
                    key={name}
                    href={url}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={name}
                    title={name}
                    className="flex h-9 w-9 items-center justify-center rounded-full border border-white/[0.09] bg-white/[0.04] text-[#9a9fc4] transition-all hover:border-[#20efe0]/50 hover:bg-[#20efe0]/10 hover:text-white"
                  >
                    <Icon aria-hidden className="h-4 w-4" />
                  </a>
                ) : (
                  <Link
                    key={name}
                    href={url}
                    aria-label={name}
                    title={name}
                    className="flex h-9 w-9 items-center justify-center rounded-full border border-white/[0.09] bg-white/[0.04] text-[#ffd166] transition-all hover:border-[#ea6f2a]/60 hover:bg-[#ea6f2a]/15 hover:text-white"
                  >
                    <Icon aria-hidden className="h-4 w-4" />
                  </Link>
                )
              )}
            </div>
          </div>

          {/* 3 Clean Link Columns */}
          <div className="lg:col-span-7 grid grid-cols-2 sm:grid-cols-3 gap-6">
            {footerColumns.map((col) => (
              <div key={col.title} className="space-y-2.5">
                <h3 className="text-[11px] font-extrabold uppercase tracking-widest text-[#20efe0]">
                  {col.title}
                </h3>
                <ul className="space-y-2">
                  {col.links.map((link) => (
                    <li key={link.href}>
                      <Link
                        href={link.href}
                        className="text-xs sm:text-sm font-medium text-[#cbd5f5]/85 hover:text-white transition-colors"
                      >
                        {link.label}
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>

        <div className="mt-8 flex flex-col gap-2 border-t border-white/[0.07] pt-5 text-xs text-[#7f86ad] sm:flex-row sm:items-center sm:justify-between">
          <p>&copy; 2026 StarCast Live Media LLC. All rights reserved.</p>
          <p className="font-semibold uppercase tracking-[0.2em] text-[#ea6f2a]">
            To media and beyond
          </p>
        </div>
      </div>
    </footer>
  )
}
