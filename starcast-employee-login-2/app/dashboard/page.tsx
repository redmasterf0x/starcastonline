"use client"

import React from "react"

import { useEffect, useState } from "react"
import { authClient } from "@/lib/auth-client"
import { getMyProfile, updateMyProfile, getMySavedArticles, removeSavedArticle } from "@/app/actions/profile"
import { useFirebasePhoneAuth } from "@/lib/firebase/use-phone-auth"
import { verifyFirebasePhoneForProfile } from "@/app/actions/firebase-phone-auth"
import { Card, CardContent } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { useRouter } from "next/navigation"
import Link from "next/link"
import { ResponsiveHeader } from "@/components/responsive-header"
import { Footer } from "@/components/footer"
import { LoadingScreen } from "@/components/loading-screen"
import { Badge } from "@/components/ui/badge"
import { Music, ChevronRight, Video, ShieldAlert, Sparkles, Smartphone, CheckCircle2, AlertCircle, ShieldCheck, FileText, ExternalLink, Bell, Ticket, Palette, QrCode, History } from "lucide-react"
import { getMyBands } from "@/app/actions/bands"
import { getMyTicketHistory } from "@/app/actions/band-tickets"
import { NotificationFeed } from "@/components/dashboard/notification-feed"
import { getFrameById, getBannerById } from "@/lib/profile-progression"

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

export default function DashboardPage() {
  const [profile, setProfile] = useState<UserProfile | null>(null)
  const [userBand, setUserBand] = useState<any | null>(null)
  const [savedArticles, setSavedArticles] = useState<SavedArticle[]>([])
  const [myTickets, setMyTickets] = useState<any[]>([])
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
      // Strip the query param so refreshing doesn't re-show the banner.
      router.replace("/dashboard")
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
      setPhoneMsg({ type: "success", text: "Phone number verified and linked to your account successfully! ✓" })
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
    if (!e.target.files || !e.target.files[0] || !profile) return

    const file = e.target.files[0]
    if (file.size > 5 * 1024 * 1024) {
      setMessage("Image exceeds 5MB limit.")
      return
    }

    setUploading(true)

    // Upload file via /api/upload (Postgres + Firebase Storage)
    const uploadData = new FormData()
    uploadData.append("file", file)
    uploadData.append("folder", "avatars")

    const res = await fetch("/api/upload", { method: "POST", body: uploadData })
    if (!res.ok) {
      setMessage("Failed to upload image")
      setUploading(false)
      return
    }
    const { url: publicUrl } = await res.json()

    try {
      await updateMyProfile({ profilePic: publicUrl })
      setMessage("Profile picture updated!")
      fetchProfile()
    } catch {
      setMessage("Failed to update profile picture")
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
      setMessage("Profile saved!")
      fetchProfile()
    } catch {
      setMessage("Failed to save profile")
    }
    setSaving(false)
  }


  const handleSignOut = async () => {
    await authClient.signOut()
    window.location.href = "/articles"
  }

  if (loading) {
    return <LoadingScreen />
  }

  if (!profile) return null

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

      <main className="max-w-5xl mx-auto px-4 py-6 md:py-10 space-y-8 flex-1 w-full">
        {justVerified && (
          <div className="rounded-lg border border-green-800 bg-green-950/50 p-4 flex items-start justify-between gap-4">
            <p className="text-sm text-green-400">Your email is verified. Welcome to Starcast Media!</p>
            <button
              type="button"
              onClick={() => setJustVerified(false)}
              className="text-sm text-green-400/70 hover:text-green-400"
              aria-label="Dismiss"
            >
              &times;
            </button>
          </div>
        )}

        {/* ── NOTIFICATIONS & SOCIAL ACTIVITY ── */}
        <section>
          <NotificationFeed />
        </section>

        {/* ── PUBLIC PROFILE PREVIEW ── */}
        <section>
          <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
            <div>
              <h1 className="text-2xl font-bold text-[#f5f7ff] tracking-tight">Public Profile</h1>
              <p className="text-sm text-[#9a9fc4] mt-0.5">
                Center-aligned profile with your level progression, equipped avatar frame, and banner.
              </p>
            </div>
            <Button
              asChild
              size="sm"
              className="bg-[#ea6f2a] hover:bg-[#bc3f00] text-white font-semibold rounded-xl shadow-md"
            >
              <Link href={profile.username ? `/u/${profile.username}` : `/profile/${profile.userId}`}>
                <Palette className="w-4 h-4 mr-1.5 shrink-0" />
                Open Profile &amp; Equip Frames
              </Link>
            </Button>
          </div>

          {(() => {
            const eqFrame = getFrameById(profile.equippedFrame)
            const eqBanner = getBannerById(profile.equippedBanner)
            return (
              <div className="rounded-2xl border border-[#20205a] bg-[#0c0c3f]/75 overflow-hidden shadow-xl">
                <div className={`relative h-28 sm:h-32 overflow-hidden ${eqBanner.bgClass}`}>
                  <div className="absolute inset-0 bg-gradient-to-t from-[#0c0c3f] via-transparent to-transparent" />
                </div>

                <div className="-mt-12 px-5 pb-5 flex flex-col items-center text-center relative z-10">
                  <div
                    className={`relative w-24 h-24 rounded-full p-[4px] overflow-hidden flex items-center justify-center ${eqFrame.ringClass}`}
                  >
                    {eqFrame.animatedConic && (
                      <div
                        className="absolute -inset-4 animate-spin pointer-events-none"
                        style={{ background: eqFrame.animatedConic, animationDuration: "5s" }}
                      />
                    )}
                    <div className="relative z-10 w-full h-full rounded-full bg-[#05052d] border-2 border-[#05052d] overflow-hidden flex items-center justify-center">
                      {profile.profilePic ? (
                        <img
                          src={profile.profilePic}
                          alt="Profile"
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <span className="text-2xl font-bold text-[#f5f7ff]">
                          {profile.firstName?.[0]}
                          {profile.lastName?.[0]}
                        </span>
                      )}
                    </div>
                  </div>

                  <p className="text-lg font-bold text-[#f5f7ff] mt-2.5">
                    {profile.firstName} {profile.lastName}
                  </p>
                  {profile.username && (
                    <p className="text-xs font-mono text-[#9a9fc4]">@{profile.username}</p>
                  )}
                  {profile.isEmployee && (
                    <span className="inline-block px-2.5 py-0.5 rounded-full text-xs bg-[#ea6f2a]/20 text-[#ea6f2a] border border-[#ea6f2a]/30 mt-1.5">
                      Crew
                    </span>
                  )}
                  {profile.bio ? (
                    <p className="text-sm text-[#9a9fc4] mt-2 max-w-lg leading-relaxed line-clamp-3">
                      {profile.bio}
                    </p>
                  ) : (
                    <p className="text-sm text-[#9a9fc4]/50 mt-2 italic">No bio yet — add one below.</p>
                  )}

                  <div className="mt-4 pt-3 border-t border-[#20205a]/80 w-full max-w-md flex flex-wrap items-center justify-center gap-x-5 gap-y-1">
                    {profile.location && (
                      <span className="text-xs text-[#9a9fc4] flex items-center gap-1">
                        {profile.location}
                      </span>
                    )}
                    {profile.website && (
                      <span className="text-xs text-[#20efe0] flex items-center gap-1">
                        {profile.website.replace(/^https?:\/\//, "")}
                      </span>
                    )}
                    {!profile.location && !profile.website && (
                      <span className="text-xs text-[#9a9fc4]/50 italic">
                        No location or website added yet.
                      </span>
                    )}
                  </div>
                </div>
              </div>
            )
          })()}
        </section>

        {/* ── WORKSPACES & PORTALS ── */}
        <section>
          <div className="mb-3">
            <h2 className="text-xl font-bold text-[#f5f7ff] tracking-tight flex items-center gap-2">
              <Sparkles className="w-5 h-5 text-[#ea6f2a]" />
              Workspaces & Portals
            </h2>
            <p className="text-sm text-[#9a9fc4]">
              Access your band page, studio production controls, and administrative tools.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {/* Music & Studio Card */}
            <Link href="/music" className="block group h-full">
              <Card className="h-full border border-[#20205a] bg-[#0c0c3f]/60 transition-all hover:border-[#ea6f2a]/60 hover:shadow-[0_0_25px_rgba(234,111,42,0.15)] group-hover:bg-[#0c0c3f]/80">
                <CardContent className="p-5 flex flex-col justify-between h-full">
                  <div>
                    <div className="flex items-center justify-between mb-3">
                      <div className="flex items-center justify-center w-11 h-11 rounded-xl bg-[#ea6f2a]/15 border border-[#ea6f2a]/30 text-[#ea6f2a]">
                        <Music className="w-5 h-5" />
                      </div>
                      <Badge variant="outline" className="border-[#ea6f2a]/40 text-[#ea6f2a] bg-[#ea6f2a]/10 text-[11px]">
                        Music
                      </Badge>
                    </div>
                    <h3 className="text-lg font-semibold text-[#f5f7ff] group-hover:text-[#ea6f2a] transition-colors flex items-center justify-between">
                      Music &amp; Artist Pages
                      <ChevronRight className="w-4 h-4 text-[#9a9fc4] group-hover:text-[#ea6f2a] group-hover:translate-x-1 transition-all" />
                    </h3>
                    <p className="text-sm text-[#9a9fc4] mt-1.5 leading-relaxed">
                      Stream songs, manage your Artist, Band, Producer, or DJ page, upload tracks, and edit your music catalog.
                    </p>
                  </div>
                  {userBand ? (
                    <div className="mt-4 pt-3 border-t border-[#20205a]/60 flex items-center justify-between text-xs">
                      <span className="text-[#9a9fc4]">Active Band:</span>
                      <span className="font-semibold text-[#f5f7ff] truncate max-w-[150px]">{userBand.name}</span>
                    </div>
                  ) : (
                    <div className="mt-4 pt-3 border-t border-[#20205a]/60 text-xs text-[#ea6f2a] flex items-center justify-between">
                      <span>Register your band</span>
                      <span>&rarr;</span>
                    </div>
                  )}
                </CardContent>
              </Card>
            </Link>

            {/* Sell Tickets & Events Card */}
            <Link href="/tickets/seller-central" className="block group h-full">
              <Card className="h-full border border-[#20205a] bg-[#0c0c3f]/60 transition-all hover:border-[#ffd166]/60 hover:shadow-[0_0_25px_rgba(255,209,102,0.15)] group-hover:bg-[#0c0c3f]/80">
                <CardContent className="p-5 flex flex-col justify-between h-full">
                  <div>
                    <div className="flex items-center justify-between mb-3">
                      <div className="flex items-center justify-center w-11 h-11 rounded-xl bg-[#ffd166]/15 border border-[#ffd166]/30 text-[#ffd166]">
                        <Ticket className="w-5 h-5" />
                      </div>
                      <Badge
                        variant="outline"
                        className={
                          profile.isAdmin ||
                          profile.ticketingStatus === "approved" ||
                          userBand?.ticketing_status === "approved"
                            ? "border-emerald-500/40 text-emerald-400 bg-emerald-500/10 text-[11px]"
                            : profile.ticketingStatus === "applied" || userBand?.ticketing_status === "applied"
                            ? "border-[#ffd166]/40 text-[#ffd166] bg-[#ffd166]/10 text-[11px]"
                            : "border-[#ea6f2a]/40 text-[#ea6f2a] bg-[#ea6f2a]/10 text-[11px]"
                        }
                      >
                        {profile.isAdmin ||
                        profile.ticketingStatus === "approved" ||
                        userBand?.ticketing_status === "approved"
                          ? "Approved"
                          : profile.ticketingStatus === "applied" || userBand?.ticketing_status === "applied"
                          ? "Pending Review"
                          : "Seller Central"}
                      </Badge>
                    </div>
                    <h3 className="text-lg font-semibold text-[#f5f7ff] group-hover:text-[#ffd166] transition-colors flex items-center justify-between">
                      Ticket Seller Central
                      <ChevronRight className="w-4 h-4 text-[#9a9fc4] group-hover:text-[#ffd166] group-hover:translate-x-1 transition-all" />
                    </h3>
                    <p className="text-sm text-[#9a9fc4] mt-1.5 leading-relaxed">
                      Apply to sell event tickets, link your Stripe payout account, post events directly in Seller Central, and scan QR passes at the door.
                    </p>
                  </div>
                  <div className="mt-4 pt-3 border-t border-[#20205a]/60 text-xs flex items-center justify-between">
                    {profile.isAdmin ||
                    profile.ticketingStatus === "approved" ||
                    userBand?.ticketing_status === "approved" ? (
                      <>
                        <span className="text-emerald-400 font-semibold">Open Seller Central</span>
                        <span className="text-emerald-400">&rarr;</span>
                      </>
                    ) : profile.ticketingStatus === "applied" || userBand?.ticketing_status === "applied" ? (
                      <>
                        <span className="text-[#ffd166] font-semibold">Awaiting admin approval</span>
                        <span className="text-[#ffd166]">&rarr;</span>
                      </>
                    ) : (
                      <>
                        <span className="text-[#ea6f2a] font-semibold">Apply to sell tickets</span>
                        <span className="text-[#ea6f2a]">&rarr;</span>
                      </>
                    )}
                  </div>
                </CardContent>
              </Card>
            </Link>

            {/* Production Suite Card (Staff & Crew only) */}
            {(profile.isEmployee || profile.isAdmin) && (
              <Link href="/production" className="block group h-full">
                <Card className="h-full border border-[#20205a] bg-[#0c0c3f]/60 transition-all hover:border-[#20efe0]/60 hover:shadow-[0_0_25px_rgba(32,239,224,0.15)] group-hover:bg-[#0c0c3f]/80">
                  <CardContent className="p-5 flex flex-col justify-between h-full">
                    <div>
                      <div className="flex items-center justify-between mb-3">
                        <div className="flex items-center justify-center w-11 h-11 rounded-xl bg-[#20efe0]/15 border border-[#20efe0]/30 text-[#20efe0]">
                          <Video className="w-5 h-5" />
                        </div>
                        <Badge variant="outline" className="border-[#20efe0]/40 text-[#20efe0] bg-[#20efe0]/10 text-[11px]">
                          Staff Only
                        </Badge>
                      </div>
                      <h3 className="text-lg font-semibold text-[#f5f7ff] group-hover:text-[#20efe0] transition-colors flex items-center justify-between">
                        Live Production
                        <ChevronRight className="w-4 h-4 text-[#9a9fc4] group-hover:text-[#20efe0] group-hover:translate-x-1 transition-all" />
                      </h3>
                      <p className="text-sm text-[#9a9fc4] mt-1.5 leading-relaxed">
                        Broadcast rundowns, live camera shoot schedules, teleprompter, and crew dispatch coordination.
                      </p>
                    </div>
                    <div className="mt-4 pt-3 border-t border-[#20205a]/60 flex items-center justify-between text-xs">
                      <span className="text-[#9a9fc4]">Access Level:</span>
                      <span className="font-semibold text-[#20efe0]">Production Crew</span>
                    </div>
                  </CardContent>
                </Card>
              </Link>
            )}

            {/* Admin Console Card (Admins only) */}
            {profile.isAdmin && (
              <Link href="/admin" className="block group h-full">
                <Card className="h-full border border-[#20205a] bg-[#0c0c3f]/60 transition-all hover:border-[#ff4757]/60 hover:shadow-[0_0_25px_rgba(255,71,87,0.15)] group-hover:bg-[#0c0c3f]/80">
                  <CardContent className="p-5 flex flex-col justify-between h-full">
                    <div>
                      <div className="flex items-center justify-between mb-3">
                        <div className="flex items-center justify-center w-11 h-11 rounded-xl bg-[#ff4757]/15 border border-[#ff4757]/30 text-[#ff4757]">
                          <ShieldAlert className="w-5 h-5" />
                        </div>
                        <Badge variant="outline" className="border-[#ff4757]/40 text-[#ff4757] bg-[#ff4757]/10 text-[11px]">
                          Admin Only
                        </Badge>
                      </div>
                      <h3 className="text-lg font-semibold text-[#f5f7ff] group-hover:text-[#ff4757] transition-colors flex items-center justify-between">
                        Admin Console
                        <ChevronRight className="w-4 h-4 text-[#9a9fc4] group-hover:text-[#ff4757] group-hover:translate-x-1 transition-all" />
                      </h3>
                      <p className="text-sm text-[#9a9fc4] mt-1.5 leading-relaxed">
                        Studio session booking management, revenue & payment logs, sponsor pipeline, and user accounts.
                      </p>
                    </div>
                    <div className="mt-4 pt-3 border-t border-[#20205a]/60 flex items-center justify-between text-xs">
                      <span className="text-[#9a9fc4]">Access Level:</span>
                      <span className="font-semibold text-[#ff4757]">System Administrator</span>
                    </div>
                  </CardContent>
                </Card>
              </Link>
            )}
          </div>
        </section>

        {/* ── MY TICKETS & PURCHASE HISTORY ── */}
        <section>
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-lg font-semibold text-[#f5f7ff] flex items-center gap-2">
              <History className="w-4 h-4 text-[#20efe0]" />
              My Tickets &amp; Purchase History
              {myTickets.length > 0 && (
                <Badge className="bg-[#20efe0]/15 text-[#20efe0] border border-[#20efe0]/35 text-xs font-mono">
                  {myTickets.length}
                </Badge>
              )}
            </h2>
            <Link
              href="/tickets#history"
              className="text-sm text-[#20efe0] hover:underline underline-offset-2"
            >
              View full ticket history &rarr;
            </Link>
          </div>
          <Card className="border-[#20205a] bg-[#0c0c3f]/50">
            <CardContent className="pt-6">
              {myTickets.length === 0 ? (
                <div className="text-center py-6">
                  <Ticket className="w-8 h-8 mx-auto text-[#9a9fc4]/40 mb-2" />
                  <p className="text-sm text-[#9a9fc4]">You haven&apos;t purchased or claimed any tickets yet.</p>
                  <p className="text-xs text-[#9a9fc4]/60 mt-1">
                    Active QR passes and previous tickets from past shows appear here automatically.
                  </p>
                </div>
              ) : (
                <ul className="divide-y divide-[#20205a]">
                  {myTickets.slice(0, 6).map((t) => (
                    <li key={t.id} className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-0 last:pb-0">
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
        </section>

        {/* ── SAVED ARTICLES ── */}
        <section>
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-lg font-semibold text-[#f5f7ff]">Saved Articles</h2>
            <Link
              href="/articles"
              className="text-sm text-[#ea6f2a] hover:text-[#f2a04a] hover:underline underline-offset-2"
            >
              Browse articles
            </Link>
          </div>
          <Card className="border-[#20205a] bg-[#0c0c3f]/50">
            <CardContent className="pt-6">
              {savedArticles.length === 0 ? (
                <div className="text-center py-6">
                  <svg
                    xmlns="http://www.w3.org/2000/svg"
                    className="w-8 h-8 mx-auto text-[#9a9fc4]/40 mb-2"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <path d="m19 21-7-4-7 4V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z" />
                  </svg>
                  <p className="text-sm text-[#9a9fc4]">You haven&apos;t saved any articles yet.</p>
                  <p className="text-xs text-[#9a9fc4]/60 mt-1">Tap &quot;Save&quot; on any article to keep it here.</p>
                </div>
              ) : (
                <ul className="divide-y divide-[#20205a]">
                  {savedArticles.map((saved) => (
                    <li key={saved.id} className="flex items-center justify-between gap-3 py-3 first:pt-0 last:pb-0">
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
                        onClick={() => handleRemoveSaved(saved.id)}
                        size="sm"
                        variant="ghost"
                        className="text-[#9a9fc4] hover:text-red-400 hover:bg-red-950/20 flex-shrink-0"
                      >
                        Remove
                      </Button>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
        </section>

        {/* ── EDIT PROFILE ── */}
        <section>
          <h2 className="text-lg font-semibold text-[#f5f7ff] mb-3">Edit Profile</h2>
          <Card className="border-[#20205a] bg-[#0c0c3f]/50">
            <CardContent className="pt-6">
              <form onSubmit={handleSave} className="space-y-5">
                {/* Avatar */}
                <div className="flex items-center gap-4">
                  <div className="w-16 h-16 rounded-full bg-[#20205a] overflow-hidden flex-shrink-0 flex items-center justify-center">
                    {profile.profilePic ? (
                      <img src={profile.profilePic || "/placeholder.svg"} alt="Profile" className="w-full h-full object-cover" />
                    ) : (
                      <span className="text-xl font-semibold text-[#f5f7ff]">
                        {profile.firstName?.[0]}
                        {profile.lastName?.[0]}
                      </span>
                    )}
                  </div>
                  <div>
                    <label className="cursor-pointer">
                      <input
                        type="file"
                        accept="image/*"
                        onChange={handleUploadAvatar}
                        className="hidden"
                        disabled={uploading}
                      />
                      <span className="inline-flex items-center px-3 py-1.5 rounded-md bg-[#20205a] text-[#f5f7ff] hover:bg-[#2a2a66] transition-colors text-sm">
                        {uploading ? "Uploading..." : "Change Photo"}
                      </span>
                    </label>
                    <p className="text-xs text-[#9a9fc4] mt-1">JPG, PNG, GIF up to 5MB</p>
                  </div>
                </div>

                {/* Name */}
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <Label htmlFor="first_name" className="text-[#f5f7ff]">
                      First Name
                    </Label>
                    <Input
                      id="first_name"
                      name="first_name"
                      defaultValue={profile.firstName || ""}
                      required
                      className="bg-[#05052d] border-[#20205a] text-[#f5f7ff]"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="last_name" className="text-[#f5f7ff]">
                      Last Name
                    </Label>
                    <Input
                      id="last_name"
                      name="last_name"
                      defaultValue={profile.lastName || ""}
                      required
                      className="bg-[#05052d] border-[#20205a] text-[#f5f7ff]"
                    />
                  </div>
                </div>

                {/* Email (locked) */}
                <div className="space-y-1.5">
                  <Label htmlFor="email" className="text-[#f5f7ff]">
                    Email
                  </Label>
                  <Input
                    id="email"
                    value={profile.email || ""}
                    disabled
                    className="bg-[#05052d] border-[#20205a] text-[#9a9fc4]"
                  />
                  <p className="text-xs text-[#9a9fc4]">Email cannot be changed</p>
                </div>

                {/* Phone & SMS Verification */}
                <div className="space-y-2 p-3.5 bg-[#080838] border border-[#20205a] rounded-lg">
                  <div className="flex items-center justify-between">
                    <Label htmlFor="phone" className="text-[#f5f7ff] font-medium flex items-center gap-2">
                      <Smartphone className="w-4 h-4 text-[#ea6f2a]" />
                      Phone Number
                      {phoneVerified && profile.phone ? (
                        <Badge className="bg-emerald-950/80 text-emerald-400 border border-emerald-500/50 text-xs px-2 py-0.5 flex items-center gap-1 font-semibold">
                          <CheckCircle2 className="w-3 h-3 text-emerald-400" />
                          Verified
                        </Badge>
                      ) : profile.phone ? (
                        <Badge className="bg-amber-950/80 text-amber-400 border border-amber-500/50 text-xs px-2 py-0.5 flex items-center gap-1">
                          <AlertCircle className="w-3 h-3 text-amber-400" />
                          Unverified
                        </Badge>
                      ) : null}
                    </Label>
                    {profile.phone && !phoneVerified && !showPhoneVerify && (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={handleSendPhoneCode}
                        disabled={phoneSending}
                        className="h-7 text-xs border-[#ea6f2a]/40 text-[#ea6f2a] hover:bg-[#ea6f2a]/10 bg-transparent"
                      >
                        {phoneSending ? "Sending..." : "Verify via SMS"}
                      </Button>
                    )}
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
                    {(!profile.phone || phoneVal !== profile.phone || !phoneVerified) && !showPhoneVerify && phoneVal.replace(/\D/g, "").length >= 10 && (
                      <Button
                        type="button"
                        size="sm"
                        onClick={handleSendPhoneCode}
                        disabled={phoneSending}
                        className="bg-gradient-to-r from-[#ea6f2a] to-[#bc3f00] text-white shrink-0 text-xs"
                      >
                        {phoneSending ? "Sending..." : "Verify SMS"}
                      </Button>
                    )}
                  </div>
                  <p className="text-xs text-[#9a9fc4]">Used for production reminder texts and mobile sign-in. Include +1 country code.</p>

                  {/* SMS OTP verification panel */}
                  {showPhoneVerify && (
                    <div className="mt-3 p-3 bg-[#05052d] border border-[#ea6f2a]/40 rounded-md space-y-3 animate-in fade-in-50">
                      <div className="text-sm text-[#f5f7ff]">
                        We sent a 6-digit verification code to <span className="font-semibold text-[#ea6f2a]">{phoneVal}</span>.
                      </div>
                      <div className="flex gap-2 flex-wrap sm:flex-nowrap">
                        <Input
                          type="text"
                          maxLength={6}
                          placeholder="123456"
                          value={phoneOtp}
                          onChange={(e) => setPhoneOtp(e.target.value)}
                          className="bg-[#080838] border-[#ea6f2a]/40 text-[#f5f7ff] text-center tracking-widest text-lg font-mono w-36"
                        />
                        <Button
                          type="button"
                          onClick={handleVerifyPhoneCode}
                          disabled={phoneVerifying || phoneOtp.length < 6}
                          className="bg-[#ea6f2a] hover:bg-[#bc3f00] text-white text-sm"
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
                          Resend Code
                        </Button>
                      </div>
                    </div>
                  )}

                  {phoneMsg && (
                    <p className={`text-xs mt-1 ${phoneMsg.type === "success" ? "text-emerald-400" : "text-red-400"}`}>
                      {phoneMsg.text}
                    </p>
                  )}

                  {/* Invisible reCAPTCHA container for Firebase Phone Auth */}
                  <div id="recaptcha-dashboard-container" />
                </div>

                {/* Location */}
                <div className="space-y-1.5">
                  <Label htmlFor="location" className="text-[#f5f7ff]">
                    Location
                  </Label>
                  <Input
                    id="location"
                    name="location"
                    defaultValue={profile.location || ""}
                    placeholder="City, State"
                    className="bg-[#05052d] border-[#20205a] text-[#f5f7ff]"
                  />
                </div>

                {/* Website */}
                <div className="space-y-1.5">
                  <Label htmlFor="website" className="text-[#f5f7ff]">
                    Website
                  </Label>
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
                  <Label htmlFor="bio" className="text-[#f5f7ff]">
                    Bio
                  </Label>
                  <Textarea
                    id="bio"
                    name="bio"
                    defaultValue={profile.bio || ""}
                    placeholder="Tell the community about yourself..."
                    rows={4}
                    className="bg-[#05052d] border-[#20205a] text-[#f5f7ff] resize-none"
                  />
                </div>

                {message && (
                  <p className={`text-sm ${message.includes("Failed") ? "text-red-400" : "text-green-400"}`}>
                    {message}
                  </p>
                )}

                <div className="flex justify-end">
                  <Button type="submit" disabled={saving} className="bg-[#ea6f2a] hover:bg-[#bc3f00] text-[#f5f7ff]">
                    {saving ? "Saving..." : "Save Changes"}
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>
        </section>


      </main>

      <Footer />
    </div>
  )
}
