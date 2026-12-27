"use client"

import type React from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import {
  Sparkles,
  MessageSquare,
  Music,
  UserCheck,
  MessageCircle,
  User,
  Radio,
  Plus,
} from "lucide-react"
import { Button } from "@/components/ui/button"

export interface CommunityViewerInfo {
  id: string
  user_id: string
  first_name: string
  last_name: string
  bio?: string
  profile_pic?: string
  is_admin: boolean
  is_employee: boolean
}

interface CommunityLeftNavProps {
  currentViewer: CommunityViewerInfo | null
  activeTab: "deck" | "feed" | "explore" | "friends" | "messages" | "bands"
  onSelectTab: (tab: "deck" | "feed" | "explore" | "friends" | "messages" | "bands") => void
  friendRequestsCount: number
  unreadMessagesCount: number
  onFocusComposer?: () => void
}

function getInitials(first?: string, last?: string) {
  const f = (first ?? "").trim()[0] ?? ""
  const l = (last ?? "").trim()[0] ?? ""
  return `${f}${l}` || "?"
}

export function CommunityLeftNav({
  currentViewer,
  activeTab,
  onSelectTab,
  friendRequestsCount,
  unreadMessagesCount,
  onFocusComposer,
}: CommunityLeftNavProps) {
  const router = useRouter()

  const navItems = [
    {
      id: "deck" as const,
      label: "The DECK",
      icon: Sparkles,
      badge: 0,
    },
    {
      id: "feed" as const,
      label: "Discussions",
      icon: MessageSquare,
      badge: 0,
    },
    {
      id: "bands" as const,
      label: "Artists & Bands",
      icon: Music,
      badge: 0,
    },
    ...(currentViewer
      ? [
          {
            id: "friends" as const,
            label: "Friends",
            icon: UserCheck,
            badge: friendRequestsCount,
          },
          {
            id: "messages" as const,
            label: "Messages",
            icon: MessageCircle,
            badge: unreadMessagesCount,
          },
        ]
      : []),
  ]

  return (
    <aside className="hidden lg:flex lg:w-56 xl:w-60 flex-col shrink-0 sticky top-24 space-y-4">
      {/* User Profile Header or Sign-in Prompt — Cosmic Violet Dark Glass */}
      {currentViewer ? (
        <div className="rounded-2xl border border-[#a855f7]/25 bg-[#0a0a2e]/90 backdrop-blur-md p-4 shadow-lg">
          <div className="flex items-center gap-3">
            <Link
              href={`/profile/${currentViewer.id}`}
              className="relative w-10 h-10 rounded-full bg-gradient-to-tr from-[#9333ea] via-[#a855f7] to-[#c084fc] p-0.5 flex items-center justify-center overflow-hidden shrink-0"
            >
              <div className="w-full h-full rounded-full bg-[#090620] flex items-center justify-center overflow-hidden">
                {currentViewer.profile_pic ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={currentViewer.profile_pic}
                    alt={`${currentViewer.first_name} ${currentViewer.last_name}`}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <span className="text-xs font-bold text-white">
                    {getInitials(currentViewer.first_name, currentViewer.last_name)}
                  </span>
                )}
              </div>
            </Link>

            <div className="flex-1 min-w-0">
              <Link
                href={`/profile/${currentViewer.id}`}
                className="font-bold text-white text-sm truncate block hover:text-[#d8b4fe] transition-colors"
              >
                {currentViewer.first_name} {currentViewer.last_name}
              </Link>
              <Link
                href={`/profile/${currentViewer.id}`}
                className="text-xs text-[#c084fc] hover:text-white inline-flex items-center gap-1 mt-0.5 transition-colors font-medium"
              >
                <User className="w-3 h-3" /> View Profile
              </Link>
            </div>
          </div>
        </div>
      ) : (
        <div className="rounded-2xl border border-[#a855f7]/25 bg-[#0a0a2e]/90 backdrop-blur-md p-4 text-center space-y-2.5 shadow-lg">
          <div className="w-9 h-9 rounded-xl bg-[#a855f7]/20 border border-[#a855f7]/40 flex items-center justify-center mx-auto text-[#c084fc]">
            <Radio className="w-4 h-4" />
          </div>
          <h3 className="font-bold text-white text-sm">Join the Stream</h3>
          <p className="text-xs text-[#cbd5f5] leading-relaxed">
            Sign in to post to The DECK, comment, and message friends.
          </p>
          <Button
            onClick={() => router.push("/login")}
            className="w-full bg-gradient-to-r from-[#9333ea] to-[#a855f7] hover:opacity-95 text-white font-semibold rounded-lg h-9 text-xs"
          >
            Sign In / Register
          </Button>
        </div>
      )}

      {/* Sleek Single-Line Social Stream Nav */}
      <nav className="rounded-2xl border border-white/[0.09] bg-[#0a0a2e]/90 backdrop-blur-md p-2 space-y-1 shadow-lg">
        {navItems.map((item) => {
          const isActive = activeTab === item.id
          const Icon = item.icon
          return (
            <button
              key={item.id}
              onClick={() => onSelectTab(item.id)}
              className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-left text-[13px] font-semibold transition-all group ${
                isActive
                  ? "bg-gradient-to-r from-[#9333ea] to-[#a855f7] text-white font-bold shadow-md shadow-[#a855f7]/30"
                  : "text-[#cbd5f5] hover:bg-white/[0.07] hover:text-white"
              }`}
            >
              <div className="flex items-center gap-3 min-w-0">
                <Icon
                  className={`w-4 h-4 shrink-0 transition-colors ${
                    isActive ? "text-white" : "text-[#c084fc]/80 group-hover:text-[#c084fc]"
                  }`}
                />
                <span className="truncate">{item.label}</span>
              </div>

              {item.badge > 0 && (
                <span
                  className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold shrink-0 leading-none ${
                    isActive ? "bg-white text-[#9333ea]" : "bg-[#a855f7] text-white"
                  }`}
                >
                  {item.badge}
                </span>
              )}
            </button>
          )
        })}
      </nav>

      {/* Post Action Button */}
      {currentViewer && (
        <Button
          onClick={onFocusComposer}
          className="w-full bg-[#ea6f2a] hover:bg-[#bc3f00] text-white font-bold rounded-xl h-10 text-xs gap-1.5 shadow-md shadow-[#ea6f2a]/25 transition-all"
        >
          <Plus className="w-4 h-4" />
          New Post
        </Button>
      )}
    </aside>
  )
}
