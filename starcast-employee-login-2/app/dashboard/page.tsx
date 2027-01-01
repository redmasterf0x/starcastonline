"use client"

import React, { useEffect, useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { authClient } from "@/lib/auth-client"
import { getMyProfile, updateMyProfile, getMySavedArticles, removeSavedArticle } from "@/app/actions/profile"
import { useFirebasePhoneAuth } from "@/lib/firebase/use-phone-auth"
import { verifyFirebasePhoneForProfile } from "@/app/actions/firebase-phone-auth"
import { getMyBands } from "@/app/actions/bands"
import { getMyTicketHistory } from "@/app/actions/band-tickets"
import { getFrameById } from "@/lib/profile-progression"
import { Card, CardContent } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { Badge } from "@/components/ui/badge"
import { ResponsiveHeader } from "@/components/responsive-header"
import { Footer } from "@/components/footer"
import { LoadingScreen } from "@/components/loading-screen"
import { NotificationFeed } from "@/components/dashboard/notification-feed"
import { cn } from "@/lib/utils"
import {
  Music,
  ChevronRight,
  Video,
  ShieldAlert,
  Smartphone,
  CheckCircle2,
  AlertCircle,
  Ticket,
  QrCode,
  Bookmark,
  Settings,
  Bell,
  User,
  Camera,
  Loader2,
  Trash2,
} from "lucide-react"

interface UserProfile {
  id: string
  userId: string
  username?: string | null
  firstName: string
  lastName: string
  email: string
  phone: string | null
  phoneVerified?: boolean
  bio: string | null
  profilePic: string | null
  location: string | null
  website: string | null
  equippedFrame?: string
  equippedBanner?: string
  ticketingStatus?: string
  isEmployee: boolean
  isAdmin: boolean
}

interface SavedArticle {
  id: string
  articleId: string
  title: string
  slug: string | null
  createdAt: Date | string
}

type DashboardTab = "overview" | "tickets" | "saved" | "settings"

export default function DashboardPage() {
  const [profile, setProfile] = useState<UserProfile | null>(null)
  const [userBand, setUserBand] = useState<any | null>(null)
  const [savedArticles, setSavedArticles] = useState<SavedArticle[]>([])
  const [myTickets, setMyTickets] = useState<any[]>([])
  const [activeTab, setActiveTab] = useState<DashboardTab>("overview")
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [message, setMessage] = useState("")
  const [uploading, setUploading] = useState(false)
  const [justVerified, setJustVerified] = useState(false)

  // Phone verification state
  const [phoneVal, setPhoneVal] = useState("")
  const [phoneVerified, setPhoneVerified] = useState(false)
  const [showPhoneVerify, setShowPhoneVerify] = useState(false)
  const [phoneOtp, setPhoneOtp] = useState("")
  const [phoneSending, setPhoneSending] = useState(false)
  const [phoneVerifying, setPhoneVerifying] = useState(false)
  const [phoneMsg, setPhoneMsg] = useState<{ type: "success" | "error"; text: string } | null>(null)

  const router = useRouter()

  useEffect(() => {
    fetchProfile()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    const params = new URLSearchParams(window.location.search)
    if (params.get("verified") === "1") {
      setJustVerified(true)
      router.replace("/dashboard")
    }
    const tabParam = params.get("tab")
    if (tabParam === "tickets" || tabParam === "saved" || tabParam === "settings" || tabParam === "overview") {
      setActiveTab(tabParam)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const fetchProfile = async () => {
    try {
      const [data, saved, bandsData, ticketHist] = await Promise.all([
        getMyProfile(),
        getMySavedArticles(),
        getMyBands(),
        getMyTicketHistory().catch(() => ({ tickets: [] })),
      ])
      if (!data) {
        router.push("/login")
        return
      }
      setProfile(data as UserProfile)
      setPhoneVal(data.phone || "")
      setPhoneVerified(Boolean((data as any).phoneVerified))
      setSavedArticles(saved as SavedArticle[])
      setUserBand(bandsData?.[0] || null)
      setMyTickets(ticketHist?.tickets || [])
      setLoading(false)
    } catch {
      router.push("/login")
    }
  }

  const phoneAuth = useFirebasePhoneAuth("recaptcha-dashboard-container")

  const handleSendPhoneCode = async () => {
    const clean = phoneVal.trim()
    if (!clean || clean.replace(/\D/g, "").length < 10) {
      setPhoneMsg({ type: "error", text: "Please enter a valid phone number with area code." })
      return
    }
    setPhoneSending(true)
    setPhoneMsg(null)
    try {
      const res = await phoneAuth.sendOtp(clean)
      if (!res.success) {
        setPhoneMsg({ type: "error", text: res.error || "Could not send SMS code. Check the number and try again." })
      } else {
        setShowPhoneVerify(true)
        setPhoneMsg({ type: "success", text: "SMS verification code sent! Enter the 6-digit code below." })
      }
    } catch (err: any) {
      setPhoneMsg({ type: "error", text: err?.message || "Could not send SMS code. Check the number and try again." })
    } finally {
      setPhoneSending(false)
    }
  }

  const handleVerifyPhoneCode = async () => {
    if (!phoneOtp || phoneOtp.trim().length < 6) {
      setPhoneMsg({ type: "error", text: "Please enter the 6-digit verification code." })
      return
    }
    setPhoneVerifying(true)
    setPhoneMsg(null)
    try {
      const confirmRes = await phoneAuth.confirmOtp(phoneOtp.trim())
      if (!confirmRes.success || !confirmRes.idToken) {
        setPhoneMsg({ type: "error", text: confirmRes.error || "Invalid or expired code. Please try again." })
        return
      }
      const linkRes = await verifyFirebasePhoneForProfile(confirmRes.idToken)
      if (!linkRes.success) {
        setPhoneMsg({ type: "error", text: linkRes.message || "Could not link phone to account." })
        return
      }
      setPhoneVerified(true)
      setShowPhoneVerify(false)
      setPhoneOtp("")
      phoneAuth.reset()
      setPhoneMsg({ type: "success", text: "Phone number verified and linked to your account!" })
      fetchProfile()
    } catch (err: any) {
      setPhoneMsg({ type: "error", text: err?.message || "Invalid or expired code. Please try again." })
    } finally {
      setPhoneVerifying(false)
    }
  }

  const handleRemoveSaved = async (savedId: string) => {
    try {
      await removeSavedArticle(savedId)
      setSavedArticles((prev) => prev.filter((s) => s.id !== savedId))
    } catch {
      // ignore
    }
  }

  const handleUploadAvatar = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file || !profile) return

    if (file.size > 5 * 1024 * 1024) {
      setMessage("Image exceeds 5MB limit.")
      return
    }

    setUploading(true)
    setMessage("")

    const uploadData = new FormData()
    uploadData.append("file", file)
    uploadData.append("folder", "avatars")

    const res = await fetch("/api/upload", { method: "POST", body: uploadData })
    if (!res.ok) {
      setMessage("Failed to upload image.")
      setUploading(false)
      return
    }
    const { url: publicUrl } = await res.json()

    try {
      await updateMyProfile({ profilePic: publicUrl })
      setMessage("Profile picture updated!")
      fetchProfile()
    } catch {
      setMessage("Failed to update profile picture.")
    }
    setUploading(false)
  }

  const handleSave = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    if (!profile) return

    setSaving(true)
    setMessage("")

    const formData = new FormData(e.currentTarget)

    try {
      await updateMyProfile({
        firstName: formData.get("first_name") as string,
        lastName: formData.get("last_name") as string,
        phone: formData.get("phone") as string,
        bio: formData.get("bio") as string,
        location: formData.get("location") as string,
        website: formData.get("website") as string,
      })
      setMessage("Settings saved!")
      fetchProfile()
    } catch (err: any) {
      setMessage(err?.message || "Failed to save settings.")
    }
    setSaving(false)
  }

  const handleSignOut = async () => {
    await authClient.signOut()
    window.location.href = "/articles"
  }

  if (loading) return <LoadingScreen />
  if (!profile) return null

  const eqFrame = getFrameById(profile.equippedFrame)
  const profileHref = profile.username ? `/u/${profile.username}` : `/profile/${profile.userId}`

  const tabs: Array<{ id: DashboardTab; label: string; icon: React.ComponentType<{ className?: string }>; count?: number }> = [
    { id: "overview", label: "Overview", icon: Bell },
    { id: "tickets", label: "Tickets", icon: Ticket, count: myTickets.length },
    { id: "saved", label: "Saved", icon: Bookmark, count: savedArticles.length },
    { id: "settings", label: "Settings", icon: Settings },
  ]

  return (
    <div className="min-h-screen flex flex-col">
      <ResponsiveHeader
        currentPage="/dashboard"
        isAdmin={profile.isAdmin}
        isCrew={profile.isEmployee}
        isLoggedIn={true}
        onSignOut={handleSignOut}
        onLogin={() => router.push("/login")}
      />

      <div className="max-w-5xl mx-auto px-4 py-6 md:py-8 space-y-6 flex-1 w-full">
        {justVerified && (
          <div className="rounded-xl border border-emerald-500/40 bg-emerald-950/40 p-4 flex items-center justify-between gap-4">
            <p className="text-sm text-emerald-300 font-medium">
              Your email is verified. Welcome to StarCast Media!
            </p>
            <button
              type="button"
              onClick={() => setJustVerified(false)}
              className="text-sm text-emerald-300/70 hover:text-emerald-200 cursor-pointer"
              aria-label="Dismiss"
            >
              &times;
            </button>
          </div>
        )}

        {/* ── COMPACT MEMBER HEADER ── */}
        <div className="rounded-2xl border border-[#20205a] bg-[#0c0c3f]/75 backdrop-blur-md p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-xl">
          <div className="flex items-center gap-3.5 min-w-0">
            <Link
              href={profileHref}
              className={cn(
                "relative w-14 h-14 rounded-full p-[3px] shrink-0 overflow-hidden flex items-center justify-center",
                eqFrame.ringClass
              )}
            >
              {eqFrame.animatedConic && (
                <div
                  className="absolute -inset-3 animate-spin pointer-events-none"
                  style={{ background: eqFrame.animatedConic, animationDuration: "5s" }}
                />
              )}
              <div className="relative z-10 w-full h-full rounded-full bg-[#05052d] border-2 border-[#05052d] overflow-hidden flex items-center justify-center">
                {profile.profilePic ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={profile.profilePic} alt="Profile" className="w-full h-full object-cover" />
                ) : (
                  <span className="text-base font-bold text-[#f5f7ff]">
                    {profile.firstName?.[0]}
                    {profile.lastName?.[0]}
                  </span>
                )}
              </div>
            </Link>

            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-xl sm:text-2xl font-extrabold text-[#f5f7ff] tracking-tight truncate">
                  {profile.firstName} {profile.lastName}
                </h1>
                {profile.isAdmin && (
                  <Badge className="bg-purple-900/40 text-purple-300 border border-purple-500/40 text-[10px]">
                    Admin
                  </Badge>
                )}
                {profile.isEmployee && !profile.isAdmin && (
                  <Badge className="bg-[#ea6f2a]/20 text-[#ea6f2a] border border-[#ea6f2a]/35 text-[10px]">
                    Crew
                  </Badge>
                )}
              </div>
              <p className="text-xs text-[#9a9fc4] font-mono truncate">
                {profile.username ? `@${profile.username}` : profile.email}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              asChild
              size="sm"
              className="bg-[#ea6f2a] hover:bg-[#bc3f00] text-white font-semibold rounded-xl"
            >
              <Link href={profileHref}>
                <User className="w-4 h-4 mr-1.5" />
                My Profile
              </Link>
            </Button>
            {activeTab !== "settings" && (
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => setActiveTab("settings")}
                className="border-[#20205a] bg-[#05052d]/80 text-[#dbe0fb] hover:bg-[#20205a]/50 rounded-xl"
              >
                <Settings className="w-4 h-4 mr-1.5" />
                Settings
              </Button>
            )}
          </div>
        </div>

        {/* ── CLEAN TAB BAR ── */}
        <div className="flex items-center gap-2 overflow-x-auto pb-1 scrollbar-none">
          {tabs.map((tab) => {
            const Icon = tab.icon
            const isActive = activeTab === tab.id
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={cn(
                  "flex items-center gap-2 px-4 py-2 rounded-full text-xs sm:text-sm font-semibold transition-all whitespace-nowrap cursor-pointer border",
                  isActive
                    ? "bg-[#20efe0]/15 text-[#20efe0] border-[#20efe0]/45 shadow-[0_0_16px_rgba(32,239,224,0.14)]"
                    : "bg-[#0c0c3f]/60 text-[#9a9fc4] border-[#20205a]/60 hover:text-[#f5f7ff] hover:border-[#3a3a8a]"
                )}
              >
                <Icon className="w-4 h-4 shrink-0" />
                {tab.label}
                {typeof tab.count === "number" && tab.count > 0 && (
                  <span
                    className={cn(
                      "px-1.5 py-0.5 rounded-full text-[10px] font-mono font-bold",
                      isActive ? "bg-[#20efe0]/25 text-[#20efe0]" : "bg-[#20205a] text-[#cbd0f2]"
                    )}
                  >
                    {tab.count}
                  </span>
                )}
              </button>
            )
          })}
        </div>

        {/* ── TAB 1: OVERVIEW (NOTIFICATIONS + QUICK WORKSPACES) ── */}
        {activeTab === "overview" && (
          <div className="space-y-6">
            <NotificationFeed />

            {/* Compact Quick Workspaces Grid */}
            <section className="space-y-3">
              <h2 className="text-sm font-bold uppercase tracking-wider text-[#9a9fc4]">
                Quick Workspaces
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <Link href="/music" className="group block">
                  <Card className="h-full border border-[#20205a] bg-[#0c0c3f]/60 hover:border-[#ea6f2a]/60 transition-all">
                    <CardContent className="p-4 flex items-center gap-3">
                      <div className="w-10 h-10 rounded-xl bg-[#ea6f2a]/15 border border-[#ea6f2a]/30 text-[#ea6f2a] flex items-center justify-center shrink-0">
                        <Music className="w-5 h-5" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-bold text-[#f5f7ff] group-hover:text-[#ea6f2a] transition-colors truncate">
                          Music &amp; Artists
                        </p>
                        <p className="text-xs text-[#9a9fc4] truncate">
                          {userBand ? userBand.name : "Catalog & band page"}
                        </p>
                      </div>
                      <ChevronRight className="w-4 h-4 text-[#9a9fc4] group-hover:text-[#ea6f2a] shrink-0" />
                    </CardContent>
                  </Card>
                </Link>

                <Link href="/tickets" className="group block">
                  <Card className="h-full border border-[#20205a] bg-[#0c0c3f]/60 hover:border-[#ffd166]/60 transition-all">
                    <CardContent className="p-4 flex items-center gap-3">
                      <div className="w-10 h-10 rounded-xl bg-[#ffd166]/15 border border-[#ffd166]/30 text-[#ffd166] flex items-center justify-center shrink-0">
                        <Ticket className="w-5 h-5" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-bold text-[#f5f7ff] group-hover:text-[#ffd166] transition-colors truncate">
                          Top City Tickets
                        </p>
                        <p className="text-xs text-[#9a9fc4] truncate">Events &amp; Seller Central</p>
                      </div>
                      <ChevronRight className="w-4 h-4 text-[#9a9fc4] group-hover:text-[#ffd166] shrink-0" />
                    </CardContent>
                  </Card>
                </Link>

                {(profile.isEmployee || profile.isAdmin) && (
                  <Link href="/production" className="group block">
                    <Card className="h-full border border-[#20205a] bg-[#0c0c3f]/60 hover:border-[#20efe0]/60 transition-all">
                      <CardContent className="p-4 flex items-center gap-3">
                        <div className="w-10 h-10 rounded-xl bg-[#20efe0]/15 border border-[#20efe0]/30 text-[#20efe0] flex items-center justify-center shrink-0">
                          <Video className="w-5 h-5" />
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="text-sm font-bold text-[#f5f7ff] group-hover:text-[#20efe0] transition-colors truncate">
                            Production
                          </p>
                          <p className="text-xs text-[#9a9fc4] truncate">Crew &amp; shoot calls</p>
                        </div>
                        <ChevronRight className="w-4 h-4 text-[#9a9fc4] group-hover:text-[#20efe0] shrink-0" />
                      </CardContent>
                    </Card>
                  </Link>
                )}

                {profile.isAdmin && (
                  <Link href="/admin" className="group block">
                    <Card className="h-full border border-[#20205a] bg-[#0c0c3f]/60 hover:border-[#ff4757]/60 transition-all">
                      <CardContent className="p-4 flex items-center gap-3">
                        <div className="w-10 h-10 rounded-xl bg-[#ff4757]/15 border border-[#ff4757]/30 text-[#ff4757] flex items-center justify-center shrink-0">
                          <ShieldAlert className="w-5 h-5" />
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="text-sm font-bold text-[#f5f7ff] group-hover:text-[#ff4757] transition-colors truncate">
                            Admin Console
                          </p>
                          <p className="text-xs text-[#9a9fc4] truncate">Platform controls</p>
                        </div>
                        <ChevronRight className="w-4 h-4 text-[#9a9fc4] group-hover:text-[#ff4757] shrink-0" />
                      </CardContent>
                    </Card>
                  </Link>
                )}
              </div>
            </section>
          </div>
        )}

        {/* ── TAB 2: MY TICKETS ── */}
        {activeTab === "tickets" && (
          <Card className="border-[#20205a] bg-[#0c0c3f]/60">
            <CardContent className="p-5 sm:p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-lg font-bold text-[#f5f7ff] flex items-center gap-2">
                  <Ticket className="w-5 h-5 text-[#20efe0]" />
                  My Tickets &amp; Purchase History
                </h2>
                <Link href="/tickets#history" className="text-xs sm:text-sm text-[#20efe0] hover:underline">
                  Open full Tickets hub &rarr;
                </Link>
              </div>

              {myTickets.length === 0 ? (
                <div className="text-center py-10">
                  <Ticket className="w-9 h-9 mx-auto text-[#9a9fc4]/40 mb-2" />
                  <p className="text-sm text-[#f5f7ff] font-medium">No tickets yet</p>
                  <p className="text-xs text-[#9a9fc4] mt-1">
                    Active QR passes and past show stubs will appear here automatically.
                  </p>
                </div>
              ) : (
                <ul className="divide-y divide-[#20205a]">
                  {myTickets.map((t) => (
                    <li
                      key={t.id}
                      className="flex flex-wrap items-center justify-between gap-3 py-3.5 first:pt-0 last:pb-0"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="text-[#f5f7ff] font-semibold truncate">{t.eventTitle}</p>
                          <Badge
                            variant="outline"
                            className={
                              t.status === "checked_in"
                                ? "border-emerald-500/40 text-emerald-400 bg-emerald-500/10 text-[10px]"
                                : t.isPastOrUsed
                                ? "border-[#e845d6]/40 text-[#f0abfc] bg-[#e845d6]/10 text-[10px]"
                                : "border-[#20efe0]/40 text-[#20efe0] bg-[#20efe0]/10 text-[10px]"
                            }
                          >
                            {t.status === "checked_in"
                              ? "Checked In"
                              : t.orderStatus === "refunded" || t.status === "refunded"
                              ? "Refunded"
                              : t.isEventPast
                              ? "Previous Ticket"
                              : "Active Pass"}
                          </Badge>
                        </div>
                        <p className="text-xs text-[#9a9fc4] mt-0.5">
                          Ticket #{t.ticketNumber} &bull; {t.venueName} &bull;{" "}
                          {new Date(t.eventDate).toLocaleDateString("en-US", {
                            timeZone: "America/Chicago",
                            month: "short",
                            day: "numeric",
                            year: "numeric",
                          })}{" "}
                          &bull; {t.unitPriceCents > 0 ? `$${(t.unitPriceCents / 100).toFixed(2)}` : "FREE"}
                        </p>
                      </div>
                      <Button
                        asChild
                        size="sm"
                        variant="outline"
                        className="border-[#20205a] bg-[#05052d] text-[#20efe0] hover:bg-[#20205a]/50 text-xs shrink-0"
                      >
                        <Link href={`/tickets/${t.qrToken}`}>
                          <QrCode className="w-3.5 h-3.5 mr-1.5" />
                          {t.isPastOrUsed ? "View Stub" : "View QR"}
                        </Link>
                      </Button>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
        )}

        {/* ── TAB 3: SAVED ARTICLES ── */}
        {activeTab === "saved" && (
          <Card className="border-[#20205a] bg-[#0c0c3f]/60">
            <CardContent className="p-5 sm:p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-lg font-bold text-[#f5f7ff] flex items-center gap-2">
                  <Bookmark className="w-5 h-5 text-[#ea6f2a]" />
                  Saved Articles
                </h2>
                <Link href="/articles" className="text-xs sm:text-sm text-[#ea6f2a] hover:underline">
                  Browse articles &rarr;
                </Link>
              </div>

              {savedArticles.length === 0 ? (
                <div className="text-center py-10">
                  <Bookmark className="w-9 h-9 mx-auto text-[#9a9fc4]/40 mb-2" />
                  <p className="text-sm text-[#f5f7ff] font-medium">No saved articles yet</p>
                  <p className="text-xs text-[#9a9fc4] mt-1">
                    Tap &quot;Save&quot; on any article to bookmark it here.
                  </p>
                </div>
              ) : (
                <ul className="divide-y divide-[#20205a]">
                  {savedArticles.map((saved) => (
                    <li
                      key={saved.id}
                      className="flex items-center justify-between gap-3 py-3.5 first:pt-0 last:pb-0"
                    >
                      <Link href={`/articles/${saved.slug}`} className="flex-1 min-w-0 group">
                        <p className="text-[#f5f7ff] font-medium truncate group-hover:text-[#ea6f2a] transition-colors">
                          {saved.title}
                        </p>
                        <p className="text-xs text-[#9a9fc4] mt-0.5">
                          Saved{" "}
                          {new Date(saved.createdAt).toLocaleDateString("en-US", {
                            month: "short",
                            day: "numeric",
                            year: "numeric",
                          })}
                        </p>
                      </Link>
                      <Button
                        type="button"
                        onClick={() => handleRemoveSaved(saved.id)}
                        size="sm"
                        variant="ghost"
                        className="text-[#9a9fc4] hover:text-red-400 hover:bg-red-950/20 shrink-0"
                      >
                        <Trash2 className="w-4 h-4" />
                      </Button>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
        )}

        {/* ── TAB 4: ACCOUNT & PROFILE SETTINGS ── */}
        {activeTab === "settings" && (
          <Card className="border-[#20205a] bg-[#0c0c3f]/60">
            <CardContent className="p-5 sm:p-6">
              <form onSubmit={handleSave} className="space-y-5">
                {/* Avatar */}
                <div className="flex items-center gap-4 pb-4 border-b border-[#20205a]/70">
                  <div className="w-16 h-16 rounded-full bg-[#20205a] overflow-hidden shrink-0 flex items-center justify-center">
                    {profile.profilePic ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={profile.profilePic} alt="Profile" className="w-full h-full object-cover" />
                    ) : (
                      <span className="text-xl font-semibold text-[#f5f7ff]">
                        {profile.firstName?.[0]}
                        {profile.lastName?.[0]}
                      </span>
                    )}
                  </div>
                  <div className="space-y-1">
                    <label className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-[#20205a] text-[#f5f7ff] hover:bg-[#2a2a66] transition-colors text-xs font-semibold cursor-pointer">
                      {uploading ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin text-[#20efe0]" />
                      ) : (
                        <Camera className="w-3.5 h-3.5 text-[#20efe0]" />
                      )}
                      {uploading ? "Uploading..." : "Change Photo"}
                      <input
                        type="file"
                        accept="image/*"
                        onChange={handleUploadAvatar}
                        className="hidden"
                        disabled={uploading}
                      />
                    </label>
                    <p className="text-xs text-[#9a9fc4]">JPG, PNG, or WebP up to 5MB</p>
                  </div>
                </div>

                {/* Name */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <Label htmlFor="first_name">First Name</Label>
                    <Input
                      id="first_name"
                      name="first_name"
                      defaultValue={profile.firstName || ""}
                      required
                      className="bg-[#05052d] border-[#20205a] text-[#f5f7ff]"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="last_name">Last Name</Label>
                    <Input
                      id="last_name"
                      name="last_name"
                      defaultValue={profile.lastName || ""}
                      required
                      className="bg-[#05052d] border-[#20205a] text-[#f5f7ff]"
                    />
                  </div>
                </div>

                {/* Email & Location */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <Label htmlFor="email">Email (locked)</Label>
                    <Input
                      id="email"
                      value={profile.email || ""}
                      disabled
                      className="bg-[#05052d]/60 border-[#20205a] text-[#9a9fc4]"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="location">Location</Label>
                    <Input
                      id="location"
                      name="location"
                      defaultValue={profile.location || ""}
                      placeholder="Topeka, KS"
                      className="bg-[#05052d] border-[#20205a] text-[#f5f7ff]"
                    />
                  </div>
                </div>

                {/* Website */}
                <div className="space-y-1.5">
                  <Label htmlFor="website">Website</Label>
                  <Input
                    id="website"
                    name="website"
                    defaultValue={profile.website || ""}
                    placeholder="https://yourwebsite.com"
                    className="bg-[#05052d] border-[#20205a] text-[#f5f7ff]"
                  />
                </div>

                {/* Bio */}
                <div className="space-y-1.5">
                  <Label htmlFor="bio">Bio</Label>
                  <Textarea
                    id="bio"
                    name="bio"
                    defaultValue={profile.bio || ""}
                    placeholder="Tell the community about yourself..."
                    rows={3}
                    className="bg-[#05052d] border-[#20205a] text-[#f5f7ff] resize-none"
                  />
                </div>

                {/* Phone & SMS Verification */}
                <div className="space-y-2.5 p-4 bg-[#080838] border border-[#20205a] rounded-xl">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <Label htmlFor="phone" className="font-medium flex items-center gap-2">
                      <Smartphone className="w-4 h-4 text-[#ea6f2a]" />
                      Phone Number
                      {phoneVerified && profile.phone ? (
                        <Badge className="bg-emerald-950/80 text-emerald-400 border border-emerald-500/50 text-[10px] px-2 py-0.5 flex items-center gap-1">
                          <CheckCircle2 className="w-3 h-3" />
                          Verified
                        </Badge>
                      ) : profile.phone ? (
                        <Badge className="bg-amber-950/80 text-amber-400 border border-amber-500/50 text-[10px] px-2 py-0.5 flex items-center gap-1">
                          <AlertCircle className="w-3 h-3" />
                          Unverified
                        </Badge>
                      ) : null}
                    </Label>
                  </div>

                  <div className="flex gap-2">
                    <Input
                      id="phone"
                      name="phone"
                      type="tel"
                      value={phoneVal}
                      onChange={(e) => {
                        setPhoneVal(e.target.value)
                        if (e.target.value !== profile.phone) {
                          setPhoneVerified(false)
                        }
                      }}
                      placeholder="+15551234567"
                      className="bg-[#05052d] border-[#20205a] text-[#f5f7ff]"
                    />
                    {(!profile.phone || phoneVal !== profile.phone || !phoneVerified) &&
                      !showPhoneVerify &&
                      phoneVal.replace(/\D/g, "").length >= 10 && (
                        <Button
                          type="button"
                          size="sm"
                          onClick={handleSendPhoneCode}
                          disabled={phoneSending}
                          className="bg-[#ea6f2a] hover:bg-[#bc3f00] text-white shrink-0 text-xs"
                        >
                          {phoneSending ? "Sending..." : "Verify SMS"}
                        </Button>
                      )}
                  </div>
                  <p className="text-xs text-[#9a9fc4]">
                    Used for production reminders and mobile phone sign-in. Include +1 country code.
                  </p>

                  {showPhoneVerify && (
                    <div className="mt-2 p-3 bg-[#05052d] border border-[#ea6f2a]/40 rounded-lg space-y-2.5">
                      <p className="text-xs text-[#f5f7ff]">
                        Enter the 6-digit code sent to <span className="font-semibold text-[#ea6f2a]">{phoneVal}</span>:
                      </p>
                      <div className="flex gap-2 flex-wrap sm:flex-nowrap">
                        <Input
                          type="text"
                          maxLength={6}
                          placeholder="123456"
                          value={phoneOtp}
                          onChange={(e) => setPhoneOtp(e.target.value)}
                          className="bg-[#080838] border-[#ea6f2a]/40 text-[#f5f7ff] text-center tracking-widest text-base font-mono w-32"
                        />
                        <Button
                          type="button"
                          onClick={handleVerifyPhoneCode}
                          disabled={phoneVerifying || phoneOtp.length < 6}
                          className="bg-[#ea6f2a] hover:bg-[#bc3f00] text-white text-xs"
                        >
                          {phoneVerifying ? "Checking..." : "Confirm Code"}
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={handleSendPhoneCode}
                          disabled={phoneSending}
                          className="text-xs text-[#9a9fc4] hover:text-[#f5f7ff]"
                        >
                          Resend
                        </Button>
                      </div>
                    </div>
                  )}

                  {phoneMsg && (
                    <p className={`text-xs ${phoneMsg.type === "success" ? "text-emerald-400" : "text-red-400"}`}>
                      {phoneMsg.text}
                    </p>
                  )}

                  <div id="recaptcha-dashboard-container" />
                </div>

                {message && (
                  <p className={`text-sm ${message.includes("Failed") || message.includes("exceeds") ? "text-red-400" : "text-emerald-400"}`}>
                    {message}
                  </p>
                )}

                <div className="flex justify-end">
                  <Button
                    type="submit"
                    disabled={saving}
                    className="bg-[#ea6f2a] hover:bg-[#bc3f00] text-white font-bold rounded-xl"
                  >
                    {saving ? "Saving..." : "Save Settings"}
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>
        )}
      </div>

      <Footer />
    </div>
  )
}
