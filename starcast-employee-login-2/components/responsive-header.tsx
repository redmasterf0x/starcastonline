"use client"

import Link from "next/link"
import { usePathname } from "next/navigation"
import { Button } from "@/components/ui/button"
import { useState, useEffect } from "react"
import {
  Menu,
  X,
  User,
  LogOut,
  LogIn,
  Bell,
} from "lucide-react"
import { brandAssets } from "@/lib/brand-assets"
import { authClient } from "@/lib/auth-client"
import { getMyProfile } from "@/app/actions/profile"
import { getUnreadNotificationCount } from "@/app/actions/notifications"
import { useInsideAppShell } from "@/components/navigation/app-shell"

interface ResponsiveHeaderProps {
  currentPage?: string
  isAdmin?: boolean
  isCrew?: boolean
  isLoggedIn?: boolean
  isTopLevel?: boolean
  onSignOut?: () => void
  onLogin?: () => void
}

export function ResponsiveHeader({
  currentPage,
  isAdmin: isAdminProp,
  isCrew: isCrewProp,
  isLoggedIn: isLoggedInProp,
  isTopLevel = false,
  onSignOut,
  onLogin,
}: ResponsiveHeaderProps) {
  const isInsideShell = useInsideAppShell()
  const pathname = usePathname()
  if (!isTopLevel && isInsideShell) {
    return null
  }

  const activePath = pathname || currentPage || ""
  const isTopCityTicketsTheme =
    activePath === "/tickets" ||
    activePath.startsWith("/events/") ||
    (activePath.startsWith("/tickets/") && !activePath.startsWith("/tickets/seller-central"))

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)
  const [loggedIn, setLoggedIn] = useState(isLoggedInProp ?? false)
  const [isAdmin, setIsAdmin] = useState(isAdminProp ?? false)
  const [isCrew, setIsCrew] = useState(isCrewProp ?? false)
  const [unreadNotifs, setUnreadNotifs] = useState(0)
  const [userProfile, setUserProfile] = useState<any>(null)

  const { data: session } = authClient.useSession()

  useEffect(() => {
    if (isAdminProp !== undefined) setIsAdmin(isAdminProp)
    if (isCrewProp !== undefined) setIsCrew(isCrewProp)
    if (isLoggedInProp !== undefined) setLoggedIn(isLoggedInProp)

    if (session?.user) {
      setLoggedIn(true)
      getUnreadNotificationCount().then((count) => setUnreadNotifs(count)).catch(() => {})
      getMyProfile()
        .then((profile: any) => {
          if (profile) {
            setUserProfile(profile)
            if (isAdminProp === undefined && isCrewProp === undefined) {
              const isAdminUser = Boolean(profile.isAdmin || profile.role === "admin")
              const isCrewUser = Boolean(
                isAdminUser ||
                  profile.isEmployee ||
                  profile.canManageCalendar ||
                  profile.role === "staff" ||
                  profile.role === "production"
              )
              setIsAdmin(isAdminUser)
              setIsCrew(isCrewUser)
            }
          }
        })
        .catch(() => {
          // Not signed in or no profile yet
        })
    } else if (session === null) {
      if (isLoggedInProp === undefined) setLoggedIn(false)
      if (isAdminProp === undefined) setIsAdmin(false)
      if (isCrewProp === undefined) setIsCrew(false)
      setUserProfile(null)
      setUnreadNotifs(0)
    }
  }, [session, isAdminProp, isCrewProp, isLoggedInProp])

  // Close mobile menu on Escape key
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setMobileMenuOpen(false)
      }
    }
    window.addEventListener("keydown", handleKeyDown)
    return () => window.removeEventListener("keydown", handleKeyDown)
  }, [])

  const handleLogin = () => {
    if (onLogin) {
      onLogin()
    } else {
      window.location.href = "/login"
    }
  }

  const handleSignOut = async () => {
    if (onSignOut) {
      onSignOut()
    } else {
      await authClient.signOut()
      window.location.href = "/"
    }
  }

  // DESKTOP: Streamlined top header links
  const desktopNavLinks: { href: string; label: string; show: boolean; external?: boolean }[] = [
    { href: "/", label: "Home", show: true },
    { href: "/watch", label: "Watch", show: true },
    { href: "/articles", label: "Articles", show: true },
    { href: "/music", label: "Music", show: true },
    { href: "/community", label: "Community", show: true },
    { href: "/merch", label: "Merch", show: true },
    { href: "/tickets", label: "Tickets", show: true },
  ]

  // MOBILE: Complete navigation list for mobile hamburger menu
  const mobileNavLinks: { href: string; label: string; show: boolean; external?: boolean }[] = [
    { href: "/", label: "Home", show: true },
    { href: "/watch", label: "Watch", show: true },
    { href: "/articles", label: "Articles", show: true },
    { href: "/music", label: "Music", show: true },
    { href: "/community", label: "The DECK & Community", show: true },
    { href: "/merch", label: "Merch", show: true },
    { href: "/tickets", label: "Tickets", show: true },
    { href: "/quiz", label: "Quiz", show: true },
    { href: "/production", label: "Production", show: isCrew || isAdmin },
    { href: "/dashboard", label: "Dashboard", show: loggedIn },
    { href: "/admin", label: "Admin", show: isAdmin },
  ]

  return (
    <header
      className={`sticky top-0 z-50 backdrop-blur-xl w-full max-w-full overflow-x-clip transition-colors duration-300 ${
        isTopCityTicketsTheme
          ? "border-b-2 border-[#20efe0]/80 bg-gradient-to-r from-[#5a0f78] via-[#d636c4] to-[#0aa6bd] shadow-[0_8px_32px_rgba(214,54,196,0.4),0_2px_18px_rgba(32,239,224,0.35)]"
          : "border-b border-[#38bdf8]/40 bg-[#0284c7] shadow-[0_8px_30px_rgba(2,132,199,0.35)]"
      }`}
    >
      <div className="mx-auto max-w-7xl px-3 sm:px-6">
        <div className="flex h-16 sm:h-20 items-center justify-between gap-2 sm:gap-4 w-full">
          {/* Left section: StarCast Logo */}
          <div className="flex items-center gap-2 sm:gap-3 min-w-0">
            {/* Left-aligned, Responsive StarCast Online Logo with BETA Tag */}
            <Link href="/" className="flex items-center gap-2 sm:gap-3.5 transition-all hover:opacity-90 group min-w-0">
              <div className="relative flex items-center justify-center shrink-0">
                <img
                  src={brandAssets.capstone.white || "/placeholder.svg"}
                  alt="StarCast Mascot"
                  className="h-9 w-9 xs:h-10 xs:w-10 sm:h-12 sm:w-12 md:h-14 md:w-14 object-contain drop-shadow-md transition-transform group-hover:scale-105"
                />
              </div>
              <div className="flex items-center gap-1.5 sm:gap-2.5 min-w-0">
                <div className="flex flex-col text-left leading-none min-w-0">
                  <div className="flex items-baseline gap-1 sm:gap-1.5 truncate">
                    <span className="text-base xs:text-lg sm:text-2xl md:text-3xl font-black tracking-wide sm:tracking-wider text-white drop-shadow-md truncate">
                      STARCAST
                    </span>
                    <span className="text-base xs:text-lg sm:text-2xl md:text-3xl font-black tracking-wide sm:tracking-wider text-[#ffd166] drop-shadow-md truncate">
                      ONLINE
                    </span>
                  </div>
                </div>
                <span className="hidden xs:inline-flex rounded-full bg-[#ea6f2a] px-1.5 sm:px-2.5 py-0.5 text-[9px] sm:text-xs font-black uppercase tracking-widest text-white shadow-md border border-white/40 ring-1 ring-[#ea6f2a]/50 shrink-0">
                  BETA
                </span>
              </div>
            </Link>
          </div>

          {/* Desktop Navigation (Streamlined on desktop) */}
          <nav className="hidden items-center gap-1 rounded-full border border-white/20 bg-[#05052d]/60 p-1 shadow-inner backdrop-blur-md lg:flex">
            {desktopNavLinks.map(
              (link) =>
                link.show && (
                  <Link
                    key={link.href}
                    href={link.href}
                    target={link.external ? "_blank" : undefined}
                    rel={link.external ? "noopener noreferrer" : undefined}
                    className={`rounded-full px-3.5 py-2 text-sm font-medium transition-colors inline-flex items-center gap-1.5 ${
                      currentPage === link.href || activePath === link.href
                        ? isTopCityTicketsTheme
                          ? "bg-gradient-to-r from-[#e845d6] to-[#20efe0] text-[#05051f] shadow-md font-extrabold"
                          : "bg-[#ea6f2a] text-white shadow-sm font-bold"
                        : link.label === "Merch"
                          ? "text-[#ffd166] font-semibold hover:bg-white/15 hover:text-white"
                          : "text-[#e2e8f0] hover:bg-white/15 hover:text-white"
                    }`}
                  >
                    {link.label}
                  </Link>
                )
            )}
          </nav>

          {/* Auth buttons */}
          <div className="hidden lg:flex items-center gap-3">
            {loggedIn ? (
              <div className="flex items-center gap-2.5">
                <Link
                  href="/dashboard"
                  title="Notifications & Dashboard"
                  className="relative inline-flex items-center justify-center h-9 px-2.5 rounded-full border border-white/25 bg-[#05052d]/60 text-white hover:bg-[#05052d] transition-colors"
                >
                  <Bell className="w-4 h-4 text-[#ffd166]" />
                  {unreadNotifs > 0 && (
                    <span className="ml-1.5 min-w-4 h-4 px-1 rounded-full bg-[#ea6f2a] text-white text-[10px] font-extrabold flex items-center justify-center">
                      {unreadNotifs > 99 ? "99+" : unreadNotifs}
                    </span>
                  )}
                </Link>
                <Button
                  onClick={handleSignOut}
                  variant="outline"
                  size="sm"
                  className="border-white/30 bg-[#05052d]/60 text-white hover:bg-[#05052d] hover:text-white"
                >
                  Sign Out
                </Button>
              </div>
            ) : (
              <Button
                onClick={handleLogin}
                size="sm"
                className="bg-[#ea6f2a] hover:bg-[#bc3f00] text-white font-semibold shadow-md shadow-[#ea6f2a]/30 border border-white/20"
              >
                Sign In / Sign Up
              </Button>
            )}
          </div>

          {/* Mobile menu toggle (Fixed: shrink-0 ml-auto so it never overflows off screen) */}
          <button
            className="shrink-0 ml-auto rounded-lg p-2 text-[#e4e7f5] transition-colors hover:bg-white/15 hover:text-[#f5f7ff] lg:hidden relative"
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            aria-label="Toggle menu"
          >
            {unreadNotifs > 0 && (
              <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-[#ea6f2a] animate-pulse" />
            )}
            {mobileMenuOpen ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
          </button>
        </div>
      </div>

        {/* Mobile menu (Comprehensive on mobile) */}
        {mobileMenuOpen && (
          <div className="flex flex-col gap-2.5 border-t border-[#6477b8]/35 bg-[#1d2053]/96 px-4 py-4 shadow-xl backdrop-blur-xl lg:hidden max-h-[80vh] overflow-y-auto">
            {mobileNavLinks.map(
              (link) =>
                link.show && (
                  <Link
                    key={link.href}
                    href={link.href}
                    target={link.external ? "_blank" : undefined}
                    rel={link.external ? "noopener noreferrer" : undefined}
                    onClick={() => setMobileMenuOpen(false)}
                    className={`text-sm font-medium py-2 px-2.5 rounded-xl transition-colors flex items-center justify-between ${
                      currentPage === link.href
                        ? "bg-[#ea6f2a]/20 text-[#ea6f2a] font-bold"
                        : "text-[#d4d8ee] hover:bg-white/10 hover:text-[#f5f7ff]"
                    }`}
                  >
                    <span>{link.label}</span>
                    {link.href === "/dashboard" && unreadNotifs > 0 && (
                      <span className="min-w-4 h-4 px-1 rounded-full bg-[#ea6f2a] text-white text-[10px] font-bold flex items-center justify-center">
                        {unreadNotifs}
                      </span>
                    )}
                  </Link>
                )
            )}
            <div className="pt-3 border-t border-[#20205a]/60">
              {loggedIn ? (
                <Button
                  onClick={handleSignOut}
                  variant="outline"
                  size="sm"
                  className="w-full border-[#aeb8dd]/45 bg-[#303568]/35 text-[#e4e7f5] hover:bg-[#8796cb]/20 hover:text-[#f5f7ff]"
                >
                  Sign Out
                </Button>
              ) : (
                <Button
                  onClick={handleLogin}
                  size="sm"
                  className="w-full bg-[#ea6f2a] hover:bg-[#f2854a] text-white font-bold"
                >
                  Sign In / Sign Up
                </Button>
              )}
            </div>
          </div>
        )}
      </header>
  )
}

export default ResponsiveHeader
