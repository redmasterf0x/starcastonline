"use client"

import React, { useState, useEffect } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import {
  LayoutDashboard,
  Music,
  Calendar,
  Shield,
  HelpCircle,
  Tv,
  ShoppingBag,
  LogOut,
  User,
  Sparkles,
  FileText,
  Home,
  Ticket,
} from "lucide-react"
import { authClient } from "@/lib/auth-client"
import { getMyProfile } from "@/app/actions/profile"
import { getUnreadNotificationCount } from "@/app/actions/notifications"
import { getRouteTheme } from "@/lib/route-theme"

interface DesktopLeftNavProps {
  currentPage?: string
  className?: string
}

export function DesktopLeftNav({ currentPage = "/", className = "" }: DesktopLeftNavProps) {
  const router = useRouter()
  const { data: session } = authClient.useSession()
  const [loggedIn, setLoggedIn] = useState(false)
  const [isAdmin, setIsAdmin] = useState(false)
  const [isCrew, setIsCrew] = useState(false)
  const [userProfile, setUserProfile] = useState<any>(null)
  const [unreadNotifs, setUnreadNotifs] = useState(0)

  useEffect(() => {
    let mounted = true

    if (session?.user) {
      setLoggedIn(true)
      getMyProfile()
        .then((res: any) => {
          const profile = res?.profile || res
          if (!mounted || !profile) return
          setUserProfile(profile)
          const p = profile
          const isStaff =
            p.role === "staff" ||
            p.role === "production" ||
            p.role === "admin" ||
            Boolean(p.isEmployee) ||
            Boolean(p.canManageCalendar) ||
            Boolean(p.isAdmin)
          const isAdm = p.role === "admin" || Boolean(p.isAdmin)
          setIsAdmin(isAdm)
          setIsCrew(isStaff)
        })
        .catch(() => { })

      getUnreadNotificationCount()
        .then((count) => {
          if (mounted) setUnreadNotifs(count)
        })
        .catch(() => { })
    } else {
      setLoggedIn(false)
      setUserProfile(null)
      setIsAdmin(false)
      setIsCrew(false)
    }

    return () => {
      mounted = false
    }
  }, [session])

  // Only show the left nav bar when signed in
  if (!session?.user || !loggedIn) {
    return null
  }

  const handleSignOut = async () => {
    await authClient.signOut()
    setLoggedIn(false)
    setUserProfile(null)
    router.push("/")
  }

  const isMusicActive =
    currentPage === "/music" ||
    currentPage?.startsWith("/music/") ||
    currentPage === "/bands" ||
    currentPage?.startsWith("/bands/")

  const primaryLinks = [
    {
      href: "/dashboard",
      label: "Dashboard",
      icon: LayoutDashboard,
      active: currentPage === "/dashboard",
      badge: unreadNotifs > 0 ? String(unreadNotifs) : undefined,
    },
    {
      href: "/profile",
      label: "Profile",
      icon: User,
      active:
        currentPage === "/profile" ||
        currentPage?.startsWith("/profile/") ||
        currentPage?.startsWith("/u/"),
    },
    {
      href: "/community",
      label: "The DECK",
      icon: Sparkles,
      active: currentPage === "/community",
    },
    {
      href: "/music",
      label: "Music",
      icon: Music,
      active: isMusicActive,
    },
    {
      href: "/watch",
      label: "Watch Shows",
      icon: Tv,
      active: currentPage === "/watch" || currentPage?.startsWith("/shows"),
    },
    {
      href: "/articles",
      label: "Articles",
      icon: FileText,
      active: currentPage === "/articles" || currentPage?.startsWith("/articles/"),
    },
    {
      href: "/merch",
      label: "Merch",
      icon: ShoppingBag,
      active: currentPage === "/merch" || currentPage?.startsWith("/merch/"),
    },
    {
      href: "/tickets",
      label: "Tickets",
      icon: Ticket,
      active:
        currentPage === "/tickets" ||
        currentPage?.startsWith("/tickets/") ||
        currentPage?.startsWith("/events/"),
    },
    {
      href: "/quiz",
      label: "Trivia Quiz",
      icon: HelpCircle,
      active: currentPage === "/quiz",
    },
    {
      href: "/",
      label: "Home",
      icon: Home,
      active: currentPage === "/",
    },
  ]

  const staffLinks = [
    ...(isCrew || isAdmin
      ? [
        {
          href: "/production",
          label: "Production",
          icon: Calendar,
          active: currentPage === "/production",
        },
      ]
      : []),
    ...(isAdmin
      ? [
        {
          href: "/admin",
          label: "Admin",
          icon: Shield,
          active: currentPage === "/admin" || currentPage?.startsWith("/admin/"),
        },
      ]
      : []),
  ]

  const displayName =
    userProfile?.displayName ||
    (userProfile?.firstName
      ? `${userProfile.firstName} ${userProfile.lastName || ""}`.trim()
      : null) ||
    userProfile?.username ||
    session?.user?.name ||
    "Member"

  const activeTheme = getRouteTheme(currentPage)

  return (
    <aside
      className={`print:hidden hidden lg:flex lg:w-56 xl:w-60 flex-col shrink-0 sticky top-16 sm:top-[72px] h-[calc(100vh-4rem)] sm:h-[calc(100vh-4.5rem)] border-r border-white/[0.08] bg-[#060622]/90 backdrop-blur-xl shadow-[4px_0_24px_rgba(0,0,0,0.35)] z-40 select-none relative overflow-hidden ${className}`}
      aria-label="Member Navigation"
    >
      {/* Route-coordinated Top Ambient Glow */}
      <div className={`pointer-events-none absolute -top-16 -left-12 w-48 h-48 rounded-full blur-3xl transition-colors duration-300 ${activeTheme.leftNavGlowClass}`} />

      {/* Prominent User Profile Header at the Top */}
      <div className="px-3.5 pt-4 pb-3.5 border-b border-white/[0.08] relative z-10">
        <Link
          href="/dashboard"
          className="group flex items-center gap-3 p-2.5 rounded-xl bg-white/[0.04] hover:bg-white/[0.08] border border-white/[0.09] transition-all"
        >
          <div className="relative w-10 h-10 rounded-full bg-gradient-to-tr from-[#ea6f2a] via-[#ffd166] to-[#20efe0] p-0.5 shrink-0">
            <div className="w-full h-full rounded-full bg-[#070726] flex items-center justify-center overflow-hidden">
              {userProfile?.profilePic ? (
                <img
                  src={userProfile.profilePic}
                  alt={displayName}
                  className="w-full h-full object-cover"
                />
              ) : (
                <User className="w-4 h-4 text-[#ffd166]" />
              )}
            </div>
            <span className="absolute bottom-0 right-0 w-2.5 h-2.5 rounded-full bg-emerald-400 ring-2 ring-[#060622]" />
          </div>

          <div className="min-w-0 flex-1">
            <div className="text-sm font-bold text-white truncate group-hover:text-[#ffd166] transition-colors">
              {displayName}
            </div>
            <div className="flex items-center gap-1.5 mt-0.5">
              {userProfile?.username ? (
                <span className="text-xs text-[#9a9fc4] font-medium truncate">
                  @{userProfile.username}
                </span>
              ) : (
                <span className="text-xs text-[#9a9fc4] font-medium truncate">
                  {isAdmin ? "Admin" : isCrew ? "Staff" : "Member"}
                </span>
              )}
              {(isAdmin || isCrew) && (
                <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-[#20efe0]/15 text-[#20efe0] border border-[#20efe0]/30 leading-none">
                  {isAdmin ? "Admin" : "Staff"}
                </span>
              )}
            </div>
          </div>
        </Link>
      </div>

      {/* Sleek Single-Line Navigation Links */}
      <nav className="flex-1 overflow-y-auto shows-row-scroll px-3 py-3.5 space-y-1 relative z-10">
        {primaryLinks.map((item) => {
          const Icon = item.icon
          const itemTheme = getRouteTheme(item.href)
          return (
            <Link
              key={item.href}
              href={item.href}
              className={`group flex items-center justify-between px-3 py-2.5 rounded-xl text-[13px] font-semibold transition-all ${item.active
                ? itemTheme.leftNavActiveClass
                : "text-[#cbd5f5] hover:bg-white/[0.06] hover:text-white"
                }`}
            >
              <div className="flex items-center gap-3 min-w-0">
                <Icon
                  className={`w-4 h-4 shrink-0 transition-colors ${item.active ? "text-current" : `${itemTheme.iconTintClass} opacity-75 group-hover:opacity-100`
                    }`}
                />
                <span className="truncate">{item.label}</span>
              </div>

              {item.badge && (
                <span
                  className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold shrink-0 leading-none ${item.active ? "bg-white text-[#05051f]" : "bg-[#ea6f2a] text-white"
                    }`}
                >
                  {item.badge}
                </span>
              )}
            </Link>
          )
        })}

        {staffLinks.length > 0 && (
          <div className="pt-3.5 mt-3.5 border-t border-white/[0.08] space-y-1">
            <div className="px-3 pb-1 text-[10px] font-bold uppercase tracking-wider text-[#20efe0]/75">
              Team
            </div>
            {staffLinks.map((item) => {
              const Icon = item.icon
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`group flex items-center justify-between px-3 py-2.5 rounded-xl text-[13px] font-semibold transition-all ${item.active
                    ? "bg-gradient-to-r from-[#ea6f2a] to-[#f07b38] text-white shadow-md shadow-[#ea6f2a]/20 font-bold"
                    : "text-[#cbd5f5] hover:bg-white/[0.06] hover:text-white"
                    }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <Icon
                      className={`w-4 h-4 shrink-0 transition-colors ${item.active ? "text-white" : "text-[#ffd166] group-hover:text-white"
                        }`}
                    />
                    <span className="truncate">{item.label}</span>
                  </div>
                </Link>
              )
            })}
          </div>
        )}
      </nav>

      {/* Minimal Sign Out Footer */}
      <div className="p-3 border-t border-white/[0.08] bg-[#040417]/70 relative z-10">
        <button
          onClick={handleSignOut}
          className="w-full flex items-center gap-3 px-3 py-2 rounded-xl text-[13px] font-semibold text-[#9a9fc4] hover:text-white hover:bg-rose-500/20 transition-colors"
        >
          <LogOut className="w-4 h-4 shrink-0 text-rose-400" />
          <span>Sign Out</span>
        </button>
      </div>
    </aside>
  )
}

export default DesktopLeftNav
