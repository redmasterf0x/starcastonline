"use client"

import { useEffect, useState } from "react"
import { authClient } from "@/lib/auth-client"
import {
  adminListUsers, adminPromoteUser, adminDemoteUser, adminSetPermission,
  adminListPendingArticles, adminListApprovedArticles,
  adminApproveArticle, adminUnpublishArticle, adminDeleteArticle,
  adminListCommunityPosts, adminPinPost, adminDeletePost,
  adminListCategories, adminCreateCategory, adminDeleteCategory,
  adminListSponsors, adminSetRole, adminSetSocialBan, adminUpdateStaffEmail,
} from "@/app/actions/admin"
import {
  adminListTicketingApplications,
  adminReviewTicketingApplication,
  adminReviewTicketEvent,
  adminListHeldEscrows,
  releaseEscrowPayout,
  releasePlatformFeeEscrow,
} from "@/app/actions/band-tickets"
import { AdminEscrowSplitChart } from "@/components/admin/escrow-split-chart"
import { StudioManager } from "@/components/studio/studio-manager"
import { AdminAnalyticsDashboard } from "@/components/admin/admin-analytics-dashboard"
import { UploadSongModal } from "@/components/music/upload-song-modal"
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { useRouter } from "next/navigation"
import Link from "next/link"
import { ResponsiveHeader } from "@/components/responsive-header"
import { Footer } from "@/components/footer"
import { 
  Users, FileText, MessageSquare, Mail, FolderOpen,
  Check, X, Pin, Trash2, Eye, Send, RefreshCw,
  UserPlus, UserMinus, Building2, ExternalLink, Star, Calendar,
  TrendingUp, BarChart3, Settings, ChevronRight, Sparkles, Music,
  Ban, ShieldCheck, Ticket, CheckCircle2, AlertCircle, DollarSign,
  LifeBuoy, Headphones,
} from "lucide-react"

interface User {
  id: string
  user_id: string
  first_name: string
  last_name: string
  email: string
  staff_email?: string
  phone?: string
  bio?: string
  profile_pic?: string
  location?: string
  website?: string
  role?: "admin" | "staff" | "user"
  is_employee: boolean
  is_admin: boolean
  can_write_articles?: boolean
  can_manage_calendar?: boolean
  username?: string
  stripe_account_id?: string | null
  stripe_account_status?: string | null
  social_banned?: boolean
  social_ban_reason?: string
  social_banned_at?: string | null
  created_at: string
}

interface Article {
  id: string
  title: string
  content: string
  subtitle?: string
  excerpt?: string
  tags?: string[]
  approved: boolean
  created_at: string
  employee_id: string
  slug?: string
  employee?: {
    first_name: string
    last_name: string
  }
}

interface CommunityPost {
  id: string
  title: string
  content: string
  pinned: boolean
  created_at: string
  employee_id: string
  star_count?: number
  users?: {
    first_name: string
    last_name: string
    profile_pic?: string
  }
}

interface Category {
  id: string
  name: string
  slug: string
  icon: string
}

interface InboxMessage {
  id: string
  resend_id: string | null
  from_email: string
  from_name: string | null
  to_email: string
  subject: string
  text_body: string | null
  html_body: string | null
  is_read: boolean
  replied_at: string | null
  created_at: string
}

interface Sponsor {
  id: string
  company_name: string
  company_email: string
  contact_name: string
  package_name: string
  amount_cents: number
  status: string
  created_at: string
}

type AdminTab = "overview" | "members" | "studio" | "content" | "sponsors" | "ticketing"

export default function AdminPage() {
  const [loading, setLoading] = useState(true)
  const [activeTab, setActiveTab] = useState<AdminTab>("overview")
  const [users, setUsers] = useState<User[]>([])
  const [pendingArticles, setPendingArticles] = useState<Article[]>([])
  const [approvedArticles, setApprovedArticles] = useState<Article[]>([])
  const [communityPosts, setCommunityPosts] = useState<CommunityPost[]>([])
  const [categories, setCategories] = useState<Category[]>([])
  const [sponsors, setSponsors] = useState<Sponsor[]>([])
  const [ticketingApps, setTicketingApps] = useState<any[]>([])
  const [heldEscrows, setHeldEscrows] = useState<any[]>([])
  const [escrowBusy, setEscrowBusy] = useState<string | null>(null)
  const [escrowFeedback, setEscrowFeedback] = useState("")
  const [confirmDialog, setConfirmDialog] = useState<{ open: boolean; user: User | null; action: 'promote' | 'revoke' }>({ open: false, user: null, action: 'promote' })
  const [categoryDialog, setCategoryDialog] = useState(false)
  const [newCategoryName, setNewCategoryName] = useState("")
  const [newCategoryIcon, setNewCategoryIcon] = useState("")
  const [memberSearch, setMemberSearch] = useState("")
  const [previewArticle, setPreviewArticle] = useState<Article | null>(null)
  const [uploadSongOpen, setUploadSongOpen] = useState(false)
  const [editingStaffEmailUserId, setEditingStaffEmailUserId] = useState<string | null>(null)
  const [editingStaffEmailValue, setEditingStaffEmailValue] = useState("")
  const [savingStaffEmail, setSavingStaffEmail] = useState(false)
  const router = useRouter()

  // Derived data
  const teamMembers = users.filter((u) => u.is_employee)
  const regularUsers = users.filter((u) => !u.is_employee)

  const filteredUsers = memberSearch 
    ? users.filter(u => 
        `${u.first_name} ${u.last_name}`.toLowerCase().includes(memberSearch.toLowerCase()) ||
        u.email.toLowerCase().includes(memberSearch.toLowerCase())
      )
    : users

  const fetchUsers = async () => {
    try { setUsers(await adminListUsers() as any[]) } catch {}
  }
  const fetchPendingArticles = async () => {
    try { setPendingArticles(await adminListPendingArticles() as any[]) } catch {}
  }
  const fetchApprovedArticles = async () => {
    try { setApprovedArticles(await adminListApprovedArticles() as any[]) } catch {}
  }
  const fetchCommunityPosts = async () => {
    try { setCommunityPosts(await adminListCommunityPosts() as any[]) } catch {}
  }
  const fetchCategories = async () => {
    try { setCategories(await adminListCategories() as any[]) } catch {}
  }
  const fetchSponsors = async () => {
    try { setSponsors(await adminListSponsors() as any[]) } catch {}
  }
  const fetchTicketing = async () => {
    try {
      const [apps, escrows] = await Promise.all([
        adminListTicketingApplications(),
        adminListHeldEscrows(),
      ])
      setTicketingApps(apps as any[])
      setHeldEscrows(escrows as any[])
    } catch {}
  }

  useEffect(() => {
    const checkAuth = async () => {
      try {
        // adminListUsers() will throw "Forbidden" if not admin, or "Unauthorized" if not logged in
        const data = await adminListUsers()
        setUsers(data as any[])
        await Promise.all([
          fetchPendingArticles(), fetchApprovedArticles(),
          fetchCommunityPosts(), fetchCategories(),
          fetchSponsors(), fetchTicketing(),
        ])
        setLoading(false)
      } catch {
        router.push("/")
      }
    }
    checkAuth()
  }, [])

  // Action handlers
  const handleApproveArticle = async (articleId: string) => {
    await adminApproveArticle(articleId)
    fetchPendingArticles(); fetchApprovedArticles()
  }
  const handleUnpublishArticle = async (articleId: string) => {
    await adminUnpublishArticle(articleId)
    fetchPendingArticles(); fetchApprovedArticles()
  }
  const handleRejectArticle = async (articleId: string) => {
    await adminDeleteArticle(articleId); fetchPendingArticles()
  }
  const handleDeleteArticle = async (articleId: string) => {
    await adminDeleteArticle(articleId); fetchApprovedArticles()
  }
  const handlePinPost = async (postId: string, currentPinned: boolean) => {
    await adminPinPost(postId, !currentPinned); fetchCommunityPosts()
  }
  const handleDeletePost = async (postId: string) => {
    await adminDeletePost(postId); fetchCommunityPosts()
  }
  const handlePromoteUser = async (profileId: string) => {
    await adminPromoteUser(profileId); fetchUsers()
  }
  const handleDemoteUser = async (profileId: string) => {
    await adminDemoteUser(profileId); fetchUsers()
  }
  const handleTogglePermission = async (
    profileId: string,
    field: "canWriteArticles" | "canManageCalendar" | "isAdmin",
    value: boolean,
  ) => {
    try {
      await adminSetPermission(profileId, field, value)
      await fetchUsers()
    } catch (err: any) {
      alert(err?.message || "Failed to update permission")
    }
  }
  const handleSetRole = async (profileId: string, role: "admin" | "staff" | "production" | "user") => {
    try {
      await adminSetRole(profileId, role)
      await fetchUsers()
    } catch (err: any) {
      alert(err?.message || "Failed to update role")
    }
  }

  // Social ban: blocks likes, comments, posts, DMs and friend requests.
  const [banDialog, setBanDialog] = useState<{ user: User | null; reason: string }>({ user: null, reason: "" })
  const [banSaving, setBanSaving] = useState(false)

  const handleApplyBan = async () => {
    if (!banDialog.user) return
    setBanSaving(true)
    try {
      await adminSetSocialBan(banDialog.user.id, true, banDialog.reason)
      setBanDialog({ user: null, reason: "" })
      await fetchUsers()
    } catch (err: any) {
      alert(err?.message || "Failed to apply social ban")
    } finally {
      setBanSaving(false)
    }
  }

  const handleLiftBan = async (profileId: string) => {
    try {
      await adminSetSocialBan(profileId, false)
      await fetchUsers()
    } catch (err: any) {
      alert(err?.message || "Failed to lift social ban")
    }
  }

  const handleConfirmAction = async () => {
    if (!confirmDialog.user) return
    if (confirmDialog.action === "promote") {
      await handlePromoteUser(confirmDialog.user.id)
    } else {
      await handleDemoteUser(confirmDialog.user.id)
    }
    setConfirmDialog({ open: false, user: null, action: "promote" })
  }

  const handleCreateCategory = async () => {
    if (!newCategoryName.trim()) return
    await adminCreateCategory(newCategoryName.trim(), newCategoryIcon)
    setNewCategoryName(""); setNewCategoryIcon(""); setCategoryDialog(false)
    fetchCategories()
  }
  const handleDeleteCategory = async (categoryId: string) => {
    await adminDeleteCategory(categoryId); fetchCategories()
  }
  const pendingAppsCount = ticketingApps.filter((a) => a.ticketingStatus === "applied").length
  const pendingEventsCount = heldEscrows.filter((ev) => ev.status === "pending_approval").length
  const pendingTicketingCount = pendingAppsCount + pendingEventsCount

  const tabs: { id: AdminTab; label: string; icon: any; badge?: number }[] = [
    { id: "overview", label: "Overview", icon: BarChart3 },
    { id: "ticketing", label: "Ticketing & Escrow", icon: Ticket, badge: pendingTicketingCount },
    { id: "members", label: "Members", icon: Users, badge: users.length },
    { id: "studio", label: "Studio", icon: Music },
    { id: "content", label: "Content", icon: FileText, badge: pendingArticles.length },
    { id: "sponsors", label: "Sponsors", icon: Building2, badge: sponsors.filter(s => s.status === "paid").length },
  ]

  return (
    <div className="min-h-screen bg-transparent">
      <ResponsiveHeader isLoggedIn isAdmin />
      
      {/* Confirm Dialog */}
      <Dialog open={confirmDialog.open} onOpenChange={(open) => !open && setConfirmDialog({ open: false, user: null, action: 'promote' })}>
        <DialogContent className="bg-[#0c0c3f] border-[#20205a] text-[#f5f7ff]">
          <DialogHeader>
            <DialogTitle>{confirmDialog.action === 'promote' ? 'Promote to Team Member' : 'Remove from Team'}</DialogTitle>
            <DialogDescription className="text-[#9a9fc4]">
              {confirmDialog.action === 'promote' 
                ? `Make ${confirmDialog.user?.first_name} ${confirmDialog.user?.last_name} a team member?`
                : `Remove ${confirmDialog.user?.first_name} ${confirmDialog.user?.last_name} from the team?`
              }
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="gap-2">
            <Button variant="outline" onClick={() => setConfirmDialog({ open: false, user: null, action: 'promote' })} className="border-[#20205a] text-[#f5f7ff] hover:bg-[#20205a]/50 bg-transparent">
              Cancel
            </Button>
            <Button onClick={handleConfirmAction} className={confirmDialog.action === 'promote' ? "bg-[#ea6f2a] hover:bg-[#bc3f00]" : "bg-red-600 hover:bg-red-700"}>
              {confirmDialog.action === 'promote' ? 'Promote' : 'Remove'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Category Dialog */}
      <Dialog open={categoryDialog} onOpenChange={setCategoryDialog}>
        <DialogContent className="bg-[#0c0c3f] border-[#20205a] text-[#f5f7ff]">
          <DialogHeader>
            <DialogTitle>Create New Category</DialogTitle>
            <DialogDescription className="text-[#9a9fc4]">Add a new discussion category</DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <Input value={newCategoryName} onChange={(e) => setNewCategoryName(e.target.value)} placeholder="Category name" className="bg-[#05052d] border-[#20205a] text-[#f5f7ff]" />
            <Input value={newCategoryIcon} onChange={(e) => setNewCategoryIcon(e.target.value)} placeholder="Icon emoji (e.g., 🎮)" className="bg-[#05052d] border-[#20205a] text-[#f5f7ff]" />
          </div>
          <DialogFooter>
            <Button onClick={handleCreateCategory} className="bg-[#ea6f2a] hover:bg-[#bc3f00]">Create</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <main className="max-w-7xl mx-auto px-4 py-8">
        {/* Header */}
        <div className="mb-8 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="text-3xl font-bold text-[#f5f7ff] mb-2">Admin Dashboard</h1>
            <p className="text-[#9a9fc4]">Manage your community, content, and team</p>
          </div>
          <div className="flex items-center gap-3">
            <Button
              onClick={() => setUploadSongOpen(true)}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-gradient-to-r from-[#20efe0] via-[#00b4d8] to-[#20efe0] text-[#05052d] font-bold text-sm hover:brightness-110 shadow-lg shadow-[#20efe0]/25 transition-all cursor-pointer"
            >
              <Music className="w-4 h-4" />
              Upload &amp; Post Song
            </Button>
            <Link
              href="/admin/support"
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-gradient-to-r from-[#ea6f2a] via-[#f2a04a] to-[#ffd166] text-[#05052d] font-bold text-sm hover:brightness-110 shadow-lg shadow-[#ea6f2a]/25 transition-all"
            >
              <LifeBuoy className="w-4 h-4" />
              Support Inbox
            </Link>
          </div>
        </div>

        {/* Tab Navigation */}
        <div className="flex items-center gap-2 mb-8 overflow-x-auto pb-2 scrollbar-none">
          {tabs.map((tab) => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`flex items-center gap-2 px-5 py-2.5 rounded-full text-sm font-medium whitespace-nowrap transition-all ${
                activeTab === tab.id
                  ? "bg-[#ea6f2a] text-white shadow-lg shadow-[#ea6f2a]/20"
                  : "bg-[#0c0c3f]/60 text-[#9a9fc4] hover:bg-[#20205a]/60 hover:text-[#f5f7ff] border border-[#20205a]/50"
              }`}
            >
              <tab.icon className="w-4 h-4" />
              {tab.label}
              {tab.badge ? (
                <span className={`min-w-5 h-5 px-1.5 rounded-full text-xs flex items-center justify-center font-bold ${
                  activeTab === tab.id ? "bg-white/20" : "bg-[#ea6f2a]/20 text-[#ea6f2a]"
                }`}>
                  {tab.badge}
                </span>
              ) : null}
            </button>
          ))}
        </div>

        {/* OVERVIEW TAB */}
        {activeTab === "overview" && (
          <div className="space-y-8">
            {/* Live Visual Analytics Suite */}
            <AdminAnalyticsDashboard />

            {/* Quick Actions */}
            <div className="grid md:grid-cols-2 gap-6">
              {/* Pending Articles */}
              <Card className="border-[#20205a]/50 bg-[#0c0c3f]/60">
                <CardHeader className="pb-3">
                  <div className="flex items-center justify-between">
                    <CardTitle className="text-[#f5f7ff] text-lg">Pending Articles</CardTitle>
                    <Button variant="ghost" size="sm" onClick={() => setActiveTab("content")} className="text-[#ea6f2a] hover:text-[#f2a04a] hover:bg-transparent">
                      View All <ChevronRight className="w-4 h-4 ml-1" />
                    </Button>
                  </div>
                </CardHeader>
                <CardContent>
                  {pendingArticles.length === 0 ? (
                    <p className="text-[#9a9fc4] text-center py-6">No pending articles</p>
                  ) : (
                    <div className="space-y-3">
                      {pendingArticles.slice(0, 3).map((article) => (
                        <div key={article.id} className="flex items-center justify-between p-3 bg-[#05052d]/50 rounded-xl border border-[#20205a]/30">
                          <div className="min-w-0 flex-1">
                            <p className="font-medium text-[#f5f7ff] truncate">{article.title}</p>
                            <p className="text-xs text-[#9a9fc4]">by {article.employee?.first_name} {article.employee?.last_name}</p>
                          </div>
                          <div className="flex gap-2 ml-3">
                            <Button size="sm" onClick={() => handleApproveArticle(article.id)} className="h-8 w-8 p-0 bg-green-600 hover:bg-green-700">
                              <Check className="w-4 h-4" />
                            </Button>
                            <Button size="sm" onClick={() => handleRejectArticle(article.id)} variant="outline" className="h-8 w-8 p-0 border-red-800 text-red-400 hover:bg-red-950/50 bg-transparent">
                              <X className="w-4 h-4" />
                            </Button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </CardContent>
              </Card>

              {/* Support & Inbound Email Desk */}
              <Card className="border-[#20205a]/50 bg-[#0c0c3f]/60">
                <CardHeader className="pb-3">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <LifeBuoy className="w-5 h-5 text-[#ffd166]" />
                      <CardTitle className="text-[#f5f7ff] text-lg">Support Inbox</CardTitle>
                    </div>
                    <Link href="/admin/support">
                      <Button variant="ghost" size="sm" className="text-[#ffd166] hover:text-[#f2a04a] hover:bg-transparent">
                        Open Inbox <ChevronRight className="w-4 h-4 ml-1" />
                      </Button>
                    </Link>
                  </div>
                </CardHeader>
                <CardContent className="space-y-3">
                  <p className="text-sm text-[#9a9fc4]">
                    View live customer, sponsor & inquiry emails sent to <span className="text-[#ffd166] font-mono text-xs">staff@starcast.online</span>.
                  </p>
                  <Link href="/admin/support" className="block">
                    <Button className="w-full bg-[#20205a] hover:bg-[#ea6f2a] text-[#f5f7ff] hover:text-white transition-all">
                      Go to Support Inbox →
                    </Button>
                  </Link>
                </CardContent>
              </Card>
            </div>

            {/* Recent Members */}
            <Card className="border-[#20205a]/50 bg-[#0c0c3f]/60">
              <CardHeader className="pb-3">
                <div className="flex items-center justify-between">
                  <CardTitle className="text-[#f5f7ff] text-lg">Recent Members</CardTitle>
                  <Button variant="ghost" size="sm" onClick={() => setActiveTab("members")} className="text-[#ea6f2a] hover:text-[#f2a04a] hover:bg-transparent">
                    View All <ChevronRight className="w-4 h-4 ml-1" />
                  </Button>
                </div>
              </CardHeader>
              <CardContent>
                <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
                  {users.slice(0, 4).map((user) => (
                    <Link
                      key={user.id}
                      href={`/profile/${user.user_id}`}
                      className="flex items-center gap-3 p-3 bg-[#05052d]/50 rounded-xl border border-[#20205a]/30 hover:border-[#ea6f2a]/50 transition-all group"
                    >
                      <div className={`w-10 h-10 rounded-full flex items-center justify-center text-white font-bold text-sm ${
                        user.is_employee ? "bg-gradient-to-br from-[#ea6f2a] to-[#bc3f00]" : "bg-[#20205a]"
                      }`}>
                        {user.profile_pic ? (
                          <img src={user.profile_pic} alt="" className="w-full h-full rounded-full object-cover" />
                        ) : (
                          `${user.first_name?.[0] || ""}${user.last_name?.[0] || ""}`
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="font-medium text-[#f5f7ff] truncate group-hover:text-[#ea6f2a] transition-colors">
                          {user.first_name} {user.last_name}
                        </p>
                        <p className="text-xs text-[#9a9fc4] truncate">{user.email}</p>
                      </div>
                      {user.is_employee && (
                        <Sparkles className="w-4 h-4 text-[#ea6f2a] flex-shrink-0" />
                      )}
                    </Link>
                  ))}
                </div>
              </CardContent>
            </Card>
          </div>
        )}

        {/* MEMBERS TAB */}
        {activeTab === "members" && (
          <div className="space-y-6">
            {/* Search */}
            <div className="relative">
              <Input
                value={memberSearch}
                onChange={(e) => setMemberSearch(e.target.value)}
                placeholder="Search members by name or email..."
                className="bg-[#0c0c3f]/60 border-[#20205a]/50 text-[#f5f7ff] pl-4 pr-10 h-12 rounded-xl"
              />
            </div>

            {/* Team Members */}
            <Card className="border-[#20205a]/50 bg-[#0c0c3f]/60">
              <CardHeader>
                <CardTitle className="text-[#f5f7ff]">Team Members ({teamMembers.length})</CardTitle>
                <CardDescription className="text-[#9a9fc4]">Crew members who can create articles and access production tools</CardDescription>
              </CardHeader>
              <CardContent>
                {teamMembers.length === 0 ? (
                  <p className="text-[#9a9fc4] text-center py-8">No team members yet</p>
                ) : (
                  <div className="grid sm:grid-cols-2 gap-4">
                    {(memberSearch ? teamMembers.filter(u => filteredUsers.includes(u)) : teamMembers).map((user) => (
                      <div key={user.id} className="p-4 bg-[#05052d]/50 rounded-xl border border-[#20205a]/30 hover:border-[#ea6f2a]/30 transition-all">
                        <div className="flex items-start gap-4">
                          <Link href={`/profile/${user.user_id}`} className="flex-shrink-0">
                            <div className="w-14 h-14 rounded-full bg-gradient-to-br from-[#ea6f2a] to-[#bc3f00] p-0.5">
                              <div className="w-full h-full rounded-full bg-[#05052d] flex items-center justify-center overflow-hidden">
                                {user.profile_pic ? (
                                  <img src={user.profile_pic} alt="" className="w-full h-full object-cover" />
                                ) : (
                                  <span className="text-lg font-bold text-[#f5f7ff]">
                                    {user.first_name?.[0]}{user.last_name?.[0]}
                                  </span>
                                )}
                              </div>
                            </div>
                          </Link>
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-2 mb-1">
                              <Link href={`/profile/${user.user_id}`} className="font-semibold text-[#f5f7ff] hover:text-[#ea6f2a] transition-colors">
                                {user.first_name} {user.last_name}
                              </Link>
                              {user.is_admin && (
                                <span className="text-[10px] font-bold bg-[#ea6f2a] text-white px-1.5 py-0.5 rounded">ADMIN</span>
                              )}
                            </div>
                            <p className="text-sm text-[#9a9fc4] truncate">{user.email}</p>
                            
                            {/* Official Staff Email */}
                            <div className="mt-2 p-2 rounded-lg bg-[#05052d] border border-[#20205a]/80 flex flex-col gap-1">
                              <span className="text-[10px] uppercase tracking-wider text-[#ffd166] font-mono font-semibold flex items-center gap-1">
                                <Mail className="w-3 h-3 text-[#ea6f2a]" /> Staff Inbox Address
                              </span>
                              {editingStaffEmailUserId === user.id ? (
                                <div className="flex items-center gap-1.5 mt-1">
                                  <Input
                                    value={editingStaffEmailValue}
                                    onChange={(e) => setEditingStaffEmailValue(e.target.value)}
                                    placeholder="name.staff@starcast.online"
                                    className="h-7 text-xs bg-[#0c0c3f] border-[#20205a] text-[#20efe0] font-mono"
                                  />
                                  <Button
                                    size="sm"
                                    disabled={savingStaffEmail}
                                    onClick={async () => {
                                      setSavingStaffEmail(true)
                                      try {
                                        await adminUpdateStaffEmail(user.id, editingStaffEmailValue)
                                        setEditingStaffEmailUserId(null)
                                        await fetchUsers()
                                      } catch (err: any) {
                                        alert(err?.message || "Failed to update staff email")
                                      } finally {
                                        setSavingStaffEmail(false)
                                      }
                                    }}
                                    className="h-7 px-2 text-xs bg-[#ea6f2a] hover:bg-[#bc3f00] text-white"
                                  >
                                    Save
                                  </Button>
                                  <Button
                                    size="sm"
                                    variant="ghost"
                                    onClick={() => setEditingStaffEmailUserId(null)}
                                    className="h-7 px-2 text-xs text-[#9a9fc4]"
                                  >
                                    Cancel
                                  </Button>
                                </div>
                              ) : (
                                <div className="flex items-center justify-between gap-2">
                                  <span className="text-xs font-mono text-[#20efe0] truncate">
                                    {user.staff_email || `${user.first_name.toLowerCase()}.staff@starcast.online`}
                                  </span>
                                  <button
                                    onClick={() => {
                                      setEditingStaffEmailUserId(user.id)
                                      setEditingStaffEmailValue(user.staff_email || `${user.first_name.toLowerCase()}.staff@starcast.online`)
                                    }}
                                    className="text-[11px] text-[#ffd166] hover:underline font-semibold"
                                  >
                                    Edit
                                  </button>
                                </div>
                              )}
                            </div>

                            {/* Payout Connection Status */}
                            <div className="mt-2 flex items-center gap-1.5 text-xs">
                              <DollarSign className="w-3.5 h-3.5 text-[#22b573]" />
                              <span className="text-[#9a9fc4]">Payouts:</span>
                              {user.stripe_account_status === "active" ? (
                                <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#7fe0ae] bg-[#22b573]/15 px-2 py-0.5 rounded-full border border-[#22b573]/30">
                                  <Check className="w-3 h-3" /> Stripe Connected
                                </span>
                              ) : user.stripe_account_status === "onboarding" ? (
                                <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#f2a04a] bg-[#f2a04a]/15 px-2 py-0.5 rounded-full border border-[#f2a04a]/30">
                                  Onboarding Incomplete
                                </span>
                              ) : (
                                <span className="text-[11px] text-[#9a9fc4]/60 italic">
                                  Not linked yet
                                </span>
                              )}
                            </div>

                            {user.location && (
                              <p className="text-xs text-[#9a9fc4]/60 mt-1">{user.location}</p>
                            )}
                            {/* Role */}
                            <div className="mt-3">
                              <p className="text-[10px] uppercase tracking-wider text-[#9a9fc4]/60 mb-1.5">Role</p>
                              <Select
                                value={user.is_admin ? "admin" : (user.role || (user.is_employee ? "staff" : "user"))}
                                onValueChange={(v) => handleSetRole(user.id, v as "admin" | "staff" | "production" | "user")}
                              >
                                <SelectTrigger className="h-8 w-36 bg-[#05052d] border-[#20205a] text-[#f5f7ff] text-xs">
                                  <SelectValue />
                                </SelectTrigger>
                                <SelectContent className="bg-[#0c0c3f] border-[#20205a] text-[#f5f7ff]">
                                  <SelectItem value="user">User</SelectItem>
                                  <SelectItem value="staff">Staff</SelectItem>
                                  <SelectItem value="production">Production</SelectItem>
                                  <SelectItem value="admin">Admin</SelectItem>
                                </SelectContent>
                              </Select>
                            </div>
                            {/* Granular permissions */}
                            <div className="mt-3">
                              <p className="text-[10px] uppercase tracking-wider text-[#9a9fc4]/60 mb-1.5">Permissions</p>
                              <div className="flex flex-wrap items-center gap-2">
                                <button
                                  type="button"
                                  onClick={() => handleTogglePermission(user.id, "canWriteArticles", !user.can_write_articles)}
                                  aria-pressed={!!(user.is_admin || user.can_write_articles)}
                                  disabled={user.is_admin}
                                  className={`inline-flex items-center gap-1 text-[11px] font-medium px-2.5 py-1 rounded-full border transition-colors ${
                                    user.is_admin || user.can_write_articles
                                      ? "bg-[#ea6f2a] text-white border-[#ea6f2a]"
                                      : "bg-transparent text-[#9a9fc4] border-[#20205a] hover:border-[#ea6f2a]/50"
                                  } ${user.is_admin ? "opacity-60 cursor-not-allowed" : ""}`}
                                >
                                  <FileText className="w-3 h-3" />
                                  Articles
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleTogglePermission(user.id, "canManageCalendar", !user.can_manage_calendar)}
                                  aria-pressed={!!(user.is_admin || user.can_manage_calendar)}
                                  disabled={user.is_admin}
                                  className={`inline-flex items-center gap-1 text-[11px] font-medium px-2.5 py-1 rounded-full border transition-colors ${
                                    user.is_admin || user.can_manage_calendar
                                      ? "bg-[#ea6f2a] text-white border-[#ea6f2a]"
                                      : "bg-transparent text-[#9a9fc4] border-[#20205a] hover:border-[#ea6f2a]/50"
                                  } ${user.is_admin ? "opacity-60 cursor-not-allowed" : ""}`}
                                >
                                  <Calendar className="w-3 h-3" />
                                  Calendar
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleTogglePermission(user.id, "isAdmin", !user.is_admin)}
                                  aria-pressed={user.is_admin}
                                  className={`inline-flex items-center gap-1 text-[11px] font-medium px-2.5 py-1 rounded-full border transition-colors ${
                                    user.is_admin
                                      ? "bg-[#ea6f2a] text-white border-[#ea6f2a]"
                                      : "bg-transparent text-[#9a9fc4] border-[#20205a] hover:border-[#ea6f2a]/50"
                                  }`}
                                >
                                  <Settings className="w-3 h-3" />
                                  Admin
                                </button>
                              </div>
                              {user.is_admin && (
                                <p className="text-[10px] text-[#9a9fc4]/60 mt-1.5">Admins have every permission.</p>
                              )}
                            </div>
                          </div>
                          {!user.is_admin && (
                            <Button
                              onClick={() => setConfirmDialog({ open: true, user, action: 'revoke' })}
                              size="sm"
                              variant="outline"
                              className="border-red-800/50 text-red-400 hover:bg-red-950/30 bg-transparent h-8"
                            >
                              <UserMinus className="w-4 h-4" />
                            </Button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>

            {/* Regular Users */}
            <Card className="border-[#20205a]/50 bg-[#0c0c3f]/60">
              <CardHeader>
                <CardTitle className="text-[#f5f7ff]">Community Members ({regularUsers.length})</CardTitle>
                <CardDescription className="text-[#9a9fc4]">Regular users who can participate in the community</CardDescription>
              </CardHeader>
              <CardContent>
                {regularUsers.length === 0 ? (
                  <p className="text-[#9a9fc4] text-center py-8">No community members yet</p>
                ) : (
                  <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
                    {(memberSearch ? regularUsers.filter(u => filteredUsers.includes(u)) : regularUsers).map((user) => (
                      <div key={user.id} className="flex items-center gap-3 p-3 bg-[#05052d]/50 rounded-xl border border-[#20205a]/30 hover:border-[#20205a] transition-all">
                        <Link href={`/profile/${user.user_id}`} className="flex-shrink-0">
                          <div className="w-10 h-10 rounded-full bg-[#20205a] flex items-center justify-center overflow-hidden">
                            {user.profile_pic ? (
                              <img src={user.profile_pic} alt="" className="w-full h-full object-cover" />
                            ) : (
                              <span className="text-sm font-medium text-[#9a9fc4]">
                                {user.first_name?.[0]}{user.last_name?.[0]}
                              </span>
                            )}
                          </div>
                        </Link>
                        <div className="flex-1 min-w-0">
                          <Link href={`/profile/${user.user_id}`} className="font-medium text-[#f5f7ff] hover:text-[#ea6f2a] transition-colors text-sm truncate block">
                            {user.first_name} {user.last_name}
                          </Link>
                          <p className="text-xs text-[#9a9fc4] truncate">{user.email}</p>
                          {user.social_banned && (
                            <span
                              className="inline-flex items-center gap-1 mt-1 rounded-full bg-red-500/15 px-2 py-0.5 text-[10px] font-medium text-red-300"
                              title={user.social_ban_reason || "Social privileges suspended"}
                            >
                              <Ban className="w-3 h-3" /> Social banned
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-1.5 flex-shrink-0">
                          <Select
                            value={user.is_admin ? "admin" : (user.role || (user.is_employee ? "staff" : "user"))}
                            onValueChange={(v) => handleSetRole(user.id, v as "admin" | "staff" | "production" | "user")}
                          >
                            <SelectTrigger className="h-8 w-28 bg-[#05052d] border-[#20205a] text-[#f5f7ff] text-xs">
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent className="bg-[#0c0c3f] border-[#20205a] text-[#f5f7ff]">
                              <SelectItem value="user">User</SelectItem>
                              <SelectItem value="staff">Staff</SelectItem>
                              <SelectItem value="production">Production</SelectItem>
                              <SelectItem value="admin">Admin</SelectItem>
                            </SelectContent>
                          </Select>
                          {user.social_banned ? (
                            <Button
                              size="sm"
                              variant="outline"
                              className="h-8 px-2 border-[#20205a] text-[#9a9fc4] bg-transparent hover:bg-[#20205a]/30"
                              onClick={() => handleLiftBan(user.id)}
                              title="Lift social ban"
                            >
                              <ShieldCheck className="w-3.5 h-3.5" />
                            </Button>
                          ) : (
                            <Button
                              size="sm"
                              variant="outline"
                              className="h-8 px-2 border-red-500/30 text-red-300 bg-transparent hover:bg-red-500/10"
                              onClick={() => setBanDialog({ user, reason: "" })}
                              title="Social ban this member"
                            >
                              <Ban className="w-3.5 h-3.5" />
                            </Button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          </div>
        )}

        {/* STUDIO TAB */}
        {activeTab === "studio" && (
          <StudioManager canDelete canViewRevenue />
        )}

        {/* CONTENT TAB */}
        {activeTab === "content" && (
          <div className="space-y-6">
            {/* Pending Articles */}
            <Card className="border-[#20205a]/50 bg-[#0c0c3f]/60">
              <CardHeader>
                <CardTitle className="text-[#f5f7ff]">Pending Articles ({pendingArticles.length})</CardTitle>
                <CardDescription className="text-[#9a9fc4]">Articles waiting for approval</CardDescription>
              </CardHeader>
              <CardContent>
                {pendingArticles.length === 0 ? (
                  <p className="text-[#9a9fc4] text-center py-8">No pending articles</p>
                ) : (
                  <div className="space-y-3">
                    {pendingArticles.map((article) => (
                      <div key={article.id} className="p-4 bg-[#05052d]/50 rounded-xl border border-yellow-600/30">
                        <div className="flex items-start justify-between gap-4 mb-2">
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-2 mb-1">
                              <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-yellow-500/20 text-yellow-400 border border-yellow-500/30">
                                Pending Approval
                              </span>
                              <p className="text-xs text-[#9a9fc4]">
                                by {article.employee?.first_name} {article.employee?.last_name} • {new Date(article.created_at).toLocaleDateString()}
                              </p>
                            </div>
                            <h3 className="font-semibold text-[#f5f7ff] text-base">{article.title}</h3>
                            {article.subtitle && <p className="text-sm text-[#9a9fc4]/80">{article.subtitle}</p>}
                          </div>
                          <div className="flex gap-2 flex-shrink-0">
                            <Button
                              size="sm"
                              onClick={() => setPreviewArticle(article)}
                              variant="outline"
                              className="border-[#20205a] text-[#ea6f2a] hover:bg-[#ea6f2a]/20 bg-transparent text-xs"
                              title="Preview Article"
                            >
                              <Eye className="w-3.5 h-3.5 mr-1" /> Preview
                            </Button>
                            <Button
                              size="sm"
                              onClick={() => handleApproveArticle(article.id)}
                              className="bg-green-600 hover:bg-green-700 text-white text-xs font-semibold px-3"
                              title="Approve & Publish Publicly"
                            >
                              <Check className="w-3.5 h-3.5 mr-1" /> Approve & Publish
                            </Button>
                            <Button
                              size="sm"
                              onClick={() => handleRejectArticle(article.id)}
                              variant="outline"
                              className="border-red-800 text-red-400 hover:bg-red-950/50 bg-transparent text-xs"
                              title="Reject & Delete"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </Button>
                          </div>
                        </div>
                        <p className="text-sm text-[#9a9fc4] line-clamp-2">{article.excerpt || article.content}</p>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>

            {/* Approved Articles */}
            <Card className="border-[#20205a]/50 bg-[#0c0c3f]/60">
              <CardHeader>
                <CardTitle className="text-[#f5f7ff]">Published Articles ({approvedArticles.length})</CardTitle>
                <CardDescription className="text-[#9a9fc4]">Articles currently live and public on StarCast Online</CardDescription>
              </CardHeader>
              <CardContent>
                {approvedArticles.length === 0 ? (
                  <p className="text-[#9a9fc4] text-center py-8">No published articles yet</p>
                ) : (
                  <div className="space-y-3">
                    {approvedArticles.map((article) => (
                      <div key={article.id} className="flex items-center justify-between p-3 bg-[#05052d]/50 rounded-xl border border-[#20205a]/30">
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2 mb-0.5">
                            <span className="text-[9px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded-full bg-green-500/20 text-green-400 border border-green-500/30">
                              Live
                            </span>
                            <h3 className="font-medium text-[#f5f7ff] truncate">{article.title}</h3>
                          </div>
                          <p className="text-xs text-[#9a9fc4]">
                            by {article.employee?.first_name} {article.employee?.last_name} • {new Date(article.created_at).toLocaleDateString()}
                          </p>
                        </div>
                        <div className="flex items-center gap-2 ml-3">
                          <Button size="sm" onClick={() => router.push(`/articles/${article.slug}`)} variant="outline" className="border-[#20205a] text-[#ea6f2a] hover:bg-[#ea6f2a]/20 bg-transparent text-xs">
                            <ExternalLink className="w-3.5 h-3.5 mr-1" /> View
                          </Button>
                          <Button size="sm" onClick={() => handleUnpublishArticle(article.id)} variant="outline" className="border-yellow-600/50 text-yellow-400 hover:bg-yellow-950/30 bg-transparent text-xs">
                            Unpublish
                          </Button>
                          <Button size="sm" onClick={() => handleDeleteArticle(article.id)} variant="outline" className="border-red-800 text-red-400 hover:bg-red-950/50 bg-transparent text-xs">
                            <Trash2 className="w-3.5 h-3.5" />
                          </Button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>

            {/* ARTICLE PREVIEW MODAL */}
            <Dialog open={!!previewArticle} onOpenChange={(o) => !o && setPreviewArticle(null)}>
              <DialogContent className="bg-[#0c0c3f] border-[#20205a] text-[#f5f7ff] max-w-2xl max-h-[85vh] overflow-y-auto">
                <DialogHeader>
                  <div className="flex items-center gap-2 mb-1">
                    <span className={`text-[10px] uppercase tracking-wider px-2 py-0.5 rounded-full font-bold ${previewArticle?.approved ? "bg-green-500/20 text-green-400 border border-green-500/30" : "bg-yellow-500/20 text-yellow-400 border border-yellow-500/30"}`}>
                      {previewArticle?.approved ? "Published" : "Pending Review"}
                    </span>
                    <span className="text-xs text-[#9a9fc4]">
                      by {previewArticle?.employee?.first_name} {previewArticle?.employee?.last_name} • {previewArticle?.created_at ? new Date(previewArticle.created_at).toLocaleDateString() : ""}
                    </span>
                  </div>
                  <DialogTitle className="text-2xl font-bold text-[#f5f7ff]">{previewArticle?.title}</DialogTitle>
                  {previewArticle?.subtitle && (
                    <DialogDescription className="text-[#9a9fc4] text-base">{previewArticle.subtitle}</DialogDescription>
                  )}
                </DialogHeader>
                <div className="space-y-4 my-3 text-sm text-[#d0d5ec] leading-relaxed whitespace-pre-line">
                  {previewArticle?.excerpt && (
                    <p className="p-3 rounded-lg bg-[#05052d] border border-[#20205a] text-xs italic text-[#ea6f2a]">
                      {previewArticle.excerpt}
                    </p>
                  )}
                  <div className="bg-[#05052d]/60 p-4 rounded-xl border border-[#20205a]/50">
                    {previewArticle?.content}
                  </div>
                </div>
                <DialogFooter className="flex items-center justify-between sm:justify-between gap-2 border-t border-[#20205a] pt-4">
                  <Button
                    variant="outline"
                    onClick={() => previewArticle?.slug && window.open(`/articles/${previewArticle.slug}`, "_blank")}
                    className="border-[#20205a] text-[#ea6f2a] hover:bg-[#ea6f2a]/10 bg-transparent text-xs"
                  >
                    <ExternalLink className="w-3.5 h-3.5 mr-1" /> Open Page
                  </Button>
                  <div className="flex gap-2">
                    {!previewArticle?.approved ? (
                      <Button
                        onClick={() => {
                          if (previewArticle) {
                            handleApproveArticle(previewArticle.id)
                            setPreviewArticle(null)
                          }
                        }}
                        className="bg-green-600 hover:bg-green-700 text-white text-xs font-semibold"
                      >
                        <Check className="w-4 h-4 mr-1" /> Approve & Publish
                      </Button>
                    ) : (
                      <Button
                        onClick={() => {
                          if (previewArticle) {
                            handleUnpublishArticle(previewArticle.id)
                            setPreviewArticle(null)
                          }
                        }}
                        variant="outline"
                        className="border-yellow-600/50 text-yellow-400 hover:bg-yellow-950/30 bg-transparent text-xs font-semibold"
                      >
                        Unpublish
                      </Button>
                    )}
                    <Button
                      variant="ghost"
                      onClick={() => setPreviewArticle(null)}
                      className="text-[#9a9fc4] hover:text-[#f5f7ff] text-xs"
                    >
                      Close
                    </Button>
                  </div>
                </DialogFooter>
              </DialogContent>
            </Dialog>

            {/* Community Posts */}
            <Card className="border-[#20205a]/50 bg-[#0c0c3f]/60">
              <CardHeader>
                <CardTitle className="text-[#f5f7ff]">Community Posts</CardTitle>
                <CardDescription className="text-[#9a9fc4]">Manage community discussion posts</CardDescription>
              </CardHeader>
              <CardContent>
                {communityPosts.length === 0 ? (
                  <p className="text-[#9a9fc4] text-center py-8">No community posts</p>
                ) : (
                  <div className="space-y-3">
                    {communityPosts.map((post) => (
                      <div key={post.id} className={`p-3 bg-[#05052d]/50 rounded-xl border ${post.pinned ? 'border-[#ea6f2a]/50' : 'border-[#20205a]/30'}`}>
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-2">
                            <p className="font-medium text-[#f5f7ff]">{post.title}</p>
                            {post.pinned && <Pin className="w-4 h-4 text-[#ea6f2a]" />}
                          </div>
                          <div className="flex gap-2">
                            <Button size="sm" onClick={() => handlePinPost(post.id, post.pinned)} variant="outline" className="border-[#ea6f2a]/50 text-[#ea6f2a] hover:bg-[#ea6f2a]/20 bg-transparent h-8">
                              {post.pinned ? 'Unpin' : 'Pin'}
                            </Button>
                            <Button size="sm" onClick={() => handleDeletePost(post.id)} variant="outline" className="border-red-800 text-red-400 hover:bg-red-950/50 bg-transparent h-8">
                              <Trash2 className="w-4 h-4" />
                            </Button>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>

            {/* Categories */}
            <Card className="border-[#20205a]/50 bg-[#0c0c3f]/60">
              <CardHeader>
                <div className="flex items-center justify-between">
                  <div>
                    <CardTitle className="text-[#f5f7ff]">Categories</CardTitle>
                    <CardDescription className="text-[#9a9fc4]">Manage discussion categories</CardDescription>
                  </div>
                  <Button onClick={() => setCategoryDialog(true)} className="bg-[#ea6f2a] hover:bg-[#bc3f00]">
                    Add Category
                  </Button>
                </div>
              </CardHeader>
              <CardContent>
                <div className="flex flex-wrap gap-2">
                  {categories.map((cat) => (
                    <div key={cat.id} className="flex items-center gap-2 px-3 py-2 bg-[#05052d]/50 rounded-lg border border-[#20205a]/30">
                      <span>{cat.icon}</span>
                      <span className="text-[#f5f7ff] text-sm">{cat.name}</span>
                      <button onClick={() => handleDeleteCategory(cat.id)} className="text-red-400 hover:text-red-300 ml-1">
                        <X className="w-3 h-3" />
                      </button>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          </div>
        )}



        {/* SPONSORS TAB */}
        {activeTab === "sponsors" && (
          <Card className="border-[#20205a]/50 bg-[#0c0c3f]/60">
            <CardHeader>
              <CardTitle className="text-[#f5f7ff]">Sponsors ({sponsors.length})</CardTitle>
              <CardDescription className="text-[#9a9fc4]">Manage sponsorship purchases</CardDescription>
            </CardHeader>
            <CardContent>
              {sponsors.length === 0 ? (
                <p className="text-[#9a9fc4] text-center py-8">No sponsors yet</p>
              ) : (
                <div className="space-y-3">
                  {sponsors.map((sponsor) => (
                    <div key={sponsor.id} className={`p-4 bg-[#05052d]/50 rounded-xl border ${
                      sponsor.status === "paid" ? "border-green-600/30" : "border-[#20205a]/30"
                    }`}>
                      <div className="flex items-center justify-between">
                        <div>
                          <p className="font-semibold text-[#f5f7ff]">{sponsor.company_name}</p>
                          <p className="text-sm text-[#9a9fc4]">{sponsor.contact_name} • {sponsor.company_email}</p>
                          <div className="flex items-center gap-3 mt-2">
                            <span className="text-xs px-2 py-0.5 rounded bg-[#ea6f2a]/20 text-[#ea6f2a]">
                              {sponsor.package_name}
                            </span>
                            <span className={`text-xs px-2 py-0.5 rounded ${
                              sponsor.status === "paid" ? "bg-green-900/30 text-green-400" : "bg-yellow-900/30 text-yellow-400"
                            }`}>
                              {sponsor.status}
                            </span>
                          </div>
                        </div>
                        <div className="text-right">
                          <p className="text-xl font-bold text-[#ea6f2a]">${(sponsor.amount_cents / 100).toFixed(2)}</p>
                          <p className="text-xs text-[#9a9fc4]">{new Date(sponsor.created_at).toLocaleDateString()}</p>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        )}

        {/* TICKETING & ESCROW OVERSIGHT TAB */}
        {activeTab === "ticketing" && (
          <div className="space-y-8">
            {escrowFeedback && (
              <div className="p-4 rounded-xl bg-[#22b573]/20 border border-[#22b573]/40 text-[#22b573] text-sm flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="w-5 h-5 shrink-0" />
                  <span>{escrowFeedback}</span>
                </div>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => setEscrowFeedback("")}
                  className="text-[#22b573] hover:bg-[#22b573]/20"
                >
                  ✕
                </Button>
              </div>
            )}

            {/* 0A. StarCast Net Cut vs. Stripe Processing Fee Chart (10% Fee Pool Breakdown) */}
            <AdminEscrowSplitChart events={heldEscrows} />

            {/* 0. Ticketed Events Approval Queue (Events must be approved before tickets go on sale) */}
            <Card className="bg-[#0c0c3f]/60 border-[#ffd166]/40">
              <CardHeader className="flex flex-row items-center justify-between">
                <div>
                  <CardTitle className="text-[#f5f7ff] text-lg flex items-center gap-2">
                    <Ticket className="w-5 h-5 text-[#ffd166]" />
                    Ticketed Event Listings Approval ({pendingEventsCount} Pending)
                  </CardTitle>
                  <CardDescription className="text-[#9a9fc4]">
                    Approve newly posted ticketed events before tickets become publicly available for purchase
                  </CardDescription>
                </div>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={fetchTicketing}
                  className="border-[#20205a] text-[#9a9fc4] hover:text-[#f5f7ff] bg-transparent"
                >
                  <RefreshCw className="w-3.5 h-3.5 mr-1" /> Refresh
                </Button>
              </CardHeader>
              <CardContent>
                {heldEscrows.length === 0 ? (
                  <p className="text-sm text-[#9a9fc4] text-center py-6">No ticketed events submitted yet.</p>
                ) : (
                  <div className="divide-y divide-[#20205a]/50">
                    {[...heldEscrows]
                      .sort((a, b) => {
                        const aPend = a.status === "pending_approval" ? 0 : 1
                        const bPend = b.status === "pending_approval" ? 0 : 1
                        return aPend - bPend
                      })
                      .map((ev) => {
                        const isPending = ev.status === "pending_approval"
                        const isLive = ev.status === "active" || ev.status === "sold_out"
                        const isRejected = ev.status === "rejected"
                        return (
                          <div
                            key={`approval-${ev.id}`}
                            className="py-4 flex flex-col md:flex-row items-start md:items-center justify-between gap-4"
                          >
                            <div className="space-y-1">
                              <div className="flex flex-wrap items-center gap-2">
                                <h4 className="text-base font-bold text-[#f5f7ff]">{ev.title}</h4>
                                <span className="text-xs text-[#ffd166] font-semibold">({ev.bandName})</span>
                                <span
                                  className={`text-[10px] px-2 py-0.5 rounded-full font-bold uppercase ${
                                    isPending
                                      ? "bg-amber-500/20 text-amber-300 border border-amber-500/40"
                                      : isLive
                                      ? "bg-[#22b573]/20 text-[#22b573] border border-[#22b573]/40"
                                      : isRejected
                                      ? "bg-red-900/30 text-red-300 border border-red-700/40"
                                      : "bg-[#20205a] text-[#9a9fc4]"
                                  }`}
                                >
                                  {isPending ? "Pending Approval" : isLive ? "Approved & Live" : ev.status}
                                </span>
                                {ev.vipEnabled && (
                                  <span className="text-[10px] px-2 py-0.5 rounded-full bg-[#ffd166]/15 text-[#ffd166] border border-[#ffd166]/40 font-bold">
                                    ★ VIP (${((ev.vipPriceCents || 0) / 100).toFixed(2)} • {ev.vipTotalInventory} seats)
                                  </span>
                                )}
                              </div>
                              <p className="text-xs text-[#9a9fc4]">
                                Venue: {ev.venueName} • Date:{" "}
                                {new Date(ev.eventDate).toLocaleDateString("en-US", {
                                  timeZone: "America/Chicago",
                                  month: "short",
                                  day: "numeric",
                                  year: "numeric",
                                })}{" "}
                                at {ev.startTime || "8:00 PM"}
                              </p>
                              <p className="text-xs text-[#20efe0] font-mono">
                                GA Price: {ev.priceCents > 0 ? `$${(ev.priceCents / 100).toFixed(2)}` : "FREE"} • Inventory:{" "}
                                {ev.totalInventory} tickets
                              </p>
                            </div>

                            <div className="flex flex-wrap items-center gap-2 shrink-0">
                              <Button
                                asChild
                                variant="outline"
                                size="sm"
                                className="border-[#20205a] bg-[#05052d] text-[#cbd0f2] hover:text-white"
                              >
                                <Link href={`/events/${ev.id}`} target="_blank">
                                  <ExternalLink className="w-3.5 h-3.5 mr-1" /> Preview
                                </Link>
                              </Button>

                              {!isLive && (
                                <Button
                                  onClick={async () => {
                                    const res = await adminReviewTicketEvent(ev.id, true)
                                    if (res.success) {
                                      setEscrowFeedback(`Approved "${ev.title}" — tickets are now live for purchase!`)
                                      fetchTicketing()
                                    } else {
                                      alert(res.error || "Failed to approve event")
                                    }
                                  }}
                                  size="sm"
                                  className="bg-[#22b573] hover:bg-[#1ca266] text-black font-bold"
                                >
                                  <Check className="w-4 h-4 mr-1" /> Approve &amp; Open Sales
                                </Button>
                              )}

                              {!isRejected && (
                                <Button
                                  onClick={async () => {
                                    const res = await adminReviewTicketEvent(ev.id, false)
                                    if (res.success) {
                                      setEscrowFeedback(`Paused / rejected ticket sales for "${ev.title}".`)
                                      fetchTicketing()
                                    } else {
                                      alert(res.error || "Failed to update event status")
                                    }
                                  }}
                                  variant="outline"
                                  size="sm"
                                  className="border-red-700 text-red-400 hover:bg-red-950/40 bg-transparent"
                                >
                                  <X className="w-4 h-4 mr-1" /> {isLive ? "Pause Sales" : "Reject"}
                                </Button>
                              )}
                            </div>
                          </div>
                        )
                      })}
                  </div>
                )}
              </CardContent>
            </Card>

            {/* 1. Ticket Seller Applications */}
            <Card className="bg-[#0c0c3f]/60 border-[#20205a]/50">
              <CardHeader className="flex flex-row items-center justify-between">
                <div>
                  <CardTitle className="text-[#f5f7ff] text-lg flex items-center gap-2">
                    <Ticket className="w-5 h-5 text-[#ea6f2a]" />
                    Ticket Seller Applications
                  </CardTitle>
                  <CardDescription className="text-[#9a9fc4]">
                    Approve members to unlock Ticket Seller Central, link Stripe Connect payouts, and post events
                  </CardDescription>
                </div>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={fetchTicketing}
                  className="border-[#20205a] text-[#9a9fc4] hover:text-[#f5f7ff] bg-transparent"
                >
                  <RefreshCw className="w-3.5 h-3.5 mr-1" /> Refresh
                </Button>
              </CardHeader>
              <CardContent>
                {ticketingApps.length === 0 ? (
                  <p className="text-sm text-[#9a9fc4] text-center py-6">No ticket seller applications yet.</p>
                ) : (
                  <div className="divide-y divide-[#20205a]/50">
                    {ticketingApps.map((app) => (
                      <div key={`${app.applicationType || "band"}-${app.id}`} className="py-4 flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
                        <div>
                          <div className="flex items-center gap-2 mb-1 flex-wrap">
                            <h4 className="text-base font-bold text-[#f5f7ff]">{app.name}</h4>
                            <span className="text-[10px] px-2 py-0.5 rounded-full bg-[#20205a] text-[#cbd0f2] font-semibold uppercase">
                              {app.applicationType === "user" ? "Seller Account" : "Legacy Band"}
                            </span>
                            <span
                              className={`text-[10px] px-2 py-0.5 rounded-full font-bold uppercase ${
                                app.ticketingStatus === "approved"
                                  ? "bg-[#22b573]/20 text-[#22b573] border border-[#22b573]/40"
                                  : app.ticketingStatus === "applied"
                                  ? "bg-amber-500/20 text-amber-300 border border-amber-500/40"
                                  : "bg-red-900/30 text-red-300"
                              }`}
                            >
                              {app.ticketingStatus}
                            </span>
                            {app.stripeAccountStatus === "active" && (
                              <span className="text-[10px] px-2 py-0.5 rounded-full bg-[#20efe0]/15 text-[#20efe0] border border-[#20efe0]/30 font-mono">
                                Stripe Linked
                              </span>
                            )}
                          </div>

                          <p className="text-xs text-[#9a9fc4]">
                            Contact: {app.contactEmail || "N/A"} • Applied:{" "}
                            {app.ticketingAppliedAt ? new Date(app.ticketingAppliedAt).toLocaleDateString() : "N/A"}
                          </p>

                          {app.ticketingApplicationNotes && (
                            <p className="text-xs text-[#dbe0fb] mt-1.5 p-2 rounded-lg bg-[#05052d]/60 border border-[#20205a]/40 italic">
                              "{app.ticketingApplicationNotes}"
                            </p>
                          )}
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          {app.ticketingStatus !== "approved" && (
                            <Button
                              onClick={async () => {
                                await adminReviewTicketingApplication(app.id, true, undefined, app.applicationType || "band")
                                fetchTicketing()
                              }}
                              size="sm"
                              className="bg-[#22b573] hover:bg-[#1ca266] text-black font-semibold"
                            >
                              <Check className="w-4 h-4 mr-1" /> Approve
                            </Button>
                          )}

                          {app.ticketingStatus !== "rejected" && (
                            <Button
                              onClick={async () => {
                                await adminReviewTicketingApplication(app.id, false, undefined, app.applicationType || "band")
                                fetchTicketing()
                              }}
                              variant="outline"
                              size="sm"
                              className="border-red-700 text-red-400 hover:bg-red-950/40 bg-transparent"
                            >
                              <X className="w-4 h-4 mr-1" /> Reject
                            </Button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>

            {/* 2. Escrow Funds Oversight (24h Post-Event Release) */}
            <Card className="bg-[#0c0c3f]/60 border-[#20205a]/50">
              <CardHeader>
                <div className="flex items-center justify-between">
                  <div>
                    <CardTitle className="text-[#f5f7ff] text-lg flex items-center gap-2">
                      <ShieldCheck className="w-5 h-5 text-[#20efe0]" />
                      24-Hour Post-Event Escrow Oversight
                    </CardTitle>
                    <CardDescription className="text-[#9a9fc4]">
                      Platform holds ticket funds in escrow until 24 hours after each event to safeguard against cancellations
                    </CardDescription>
                  </div>
                </div>
              </CardHeader>
              <CardContent>
                {heldEscrows.length === 0 ? (
                  <p className="text-sm text-[#9a9fc4] text-center py-6">No ticket events found.</p>
                ) : (
                  <div className="divide-y divide-[#20205a]/50">
                    {heldEscrows.map((ev) => {
                      const now = new Date()
                      const releaseDate = ev.escrowReleaseDate ? new Date(ev.escrowReleaseDate) : null
                      const isReadyToRelease = releaseDate ? now >= releaseDate : false
                      const isReleased = ev.escrowStatus === "released"
                      const isRefundedOrCancelled =
                        ev.escrowStatus === "refunded" || ev.status === "cancelled"
                      const onlineGross = typeof ev.onlineGrossCents === "number" ? ev.onlineGrossCents : 0
                      const onlineNet = typeof ev.onlineNetCents === "number" ? ev.onlineNetCents : 0
                      const stripeFee = typeof ev.stripeFeeCents === "number" ? ev.stripeFeeCents : 0
                      const starcastCut = typeof ev.starcastNetCutCents === "number" ? ev.starcastNetCutCents : 0
                      const stripePct = onlineGross > 0 ? ((stripeFee / onlineGross) * 100).toFixed(1) : "0.0"
                      const starcastPct = onlineGross > 0 ? ((starcastCut / onlineGross) * 100).toFixed(1) : "0.0"
                      const canDisburseStarcastCut =
                        isReleased &&
                        ev.platformEscrowStatus === "held" &&
                        typeof ev.platformFeeCents === "number" &&
                        ev.platformFeeCents > 0

                      return (
                        <div key={ev.id} className="py-4 flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
                          <div>
                            <div className="flex items-center gap-2 mb-1">
                              <h4 className="text-base font-bold text-[#f5f7ff]">{ev.title}</h4>
                              <span className="text-xs text-[#ea6f2a] font-semibold">({ev.bandName})</span>
                              <span
                                className={`text-[10px] px-2 py-0.5 rounded-full font-bold uppercase ${
                                  isRefundedOrCancelled
                                    ? "bg-red-500/20 text-red-300 border border-red-500/40"
                                    : isReleased
                                      ? "bg-[#22b573]/20 text-[#22b573] border border-[#22b573]/40"
                                      : "bg-amber-500/20 text-amber-300 border border-amber-500/40"
                                }`}
                              >
                                {isRefundedOrCancelled
                                  ? "Cancelled / Refunded"
                                  : isReleased
                                    ? "Escrow Released"
                                    : "Escrow Held"}
                              </span>
                            </div>

                            <p className="text-xs text-[#9a9fc4]">
                              Venue: {ev.venueName} • Event: {new Date(ev.eventDate).toLocaleDateString()} at {ev.startTime || "8:00 PM"}
                            </p>

                            <p className="text-xs text-[#20efe0] font-mono mt-1">
                              Inventory: {ev.totalInventory - ev.remainingInventory} / {ev.totalInventory} claimed • Online Gross: $
                              {(onlineGross / 100).toFixed(2)} • Seller (90%): ${(onlineNet / 100).toFixed(2)}
                            </p>

                            {onlineGross > 0 && (
                              <p className="text-xs font-mono mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-0.5">
                                <span className="text-rose-400">
                                  Stripe Fee: ${(stripeFee / 100).toFixed(2)} ({stripePct}%)
                                </span>
                                <span className="text-[#ffd166] font-bold">
                                  StarCast Net Cut: ${(starcastCut / 100).toFixed(2)} ({starcastPct}%)
                                </span>
                              </p>
                            )}

                            <p className="text-[11px] text-[#9a9fc4] mt-0.5">
                              Escrow Release Time (24h after event end):{" "}
                              <strong>{releaseDate ? releaseDate.toLocaleString() : "24h post-show"}</strong>
                              {!isReleased && !isRefundedOrCancelled && !isReadyToRelease && releaseDate && (
                                <span className="text-amber-400 ml-1.5">
                                  ({Math.ceil((releaseDate.getTime() - now.getTime()) / (1000 * 60 * 60))} hours left)
                                </span>
                              )}
                              {!isReleased && !isRefundedOrCancelled && isReadyToRelease && !ev.stripeAccountId && (
                                <span className="text-amber-300 font-semibold ml-1.5">
                                  • Waiting for seller to link Stripe payout account
                                </span>
                              )}
                            </p>
                          </div>

                          <div className="shrink-0 flex flex-wrap items-center gap-2">
                            {canDisburseStarcastCut && (
                              <Button
                                onClick={async () => {
                                  setEscrowBusy(`fee-${ev.id}`)
                                  const res = await releasePlatformFeeEscrow(ev.id)
                                  if (res.success) {
                                    setEscrowFeedback(res.message || "StarCast cut settled!")
                                    fetchTicketing()
                                  } else {
                                    alert(res.error || "Failed to settle StarCast cut")
                                  }
                                  setEscrowBusy(null)
                                }}
                                disabled={escrowBusy === `fee-${ev.id}`}
                                size="sm"
                                className="bg-[#ffd166] hover:bg-[#f5c242] text-[#05051f] font-bold"
                              >
                                {escrowBusy === `fee-${ev.id}`
                                  ? "Settling..."
                                  : `Settle StarCast Cut ($${((ev.platformFeeCents || 0) / 100).toFixed(2)})`}
                              </Button>
                            )}
                            {!isReleased && !isRefundedOrCancelled && onlineNet > 0 && (
                              <Button
                                onClick={async () => {
                                  if (!isReadyToRelease) {
                                    const ok = window.confirm(
                                      `Release $${(onlineNet / 100).toFixed(2)} early before the 24-hour post-event hold completes?`
                                    )
                                    if (!ok) return
                                  }
                                  setEscrowBusy(ev.id)
                                  const res = await releaseEscrowPayout(ev.id, { force: !isReadyToRelease })
                                  if (res.success) {
                                    setEscrowFeedback(res.message || "Escrow transferred successfully!")
                                    fetchTicketing()
                                  } else {
                                    alert(res.error || "Failed to release escrow")
                                  }
                                  setEscrowBusy(null)
                                }}
                                disabled={escrowBusy === ev.id}
                                size="sm"
                                className={
                                  isReadyToRelease
                                    ? "bg-[#22b573] hover:bg-[#1da065] text-black font-bold"
                                    : "border border-[#ea6f2a]/60 text-[#ea6f2a] hover:bg-[#ea6f2a]/20 bg-transparent"
                                }
                              >
                                {escrowBusy === ev.id ? "Transferring..." : isReadyToRelease ? "Transfer Payout Now" : "Force Early Release"}
                              </Button>
                            )}
                          </div>
                        </div>
                      )
                    })}
                  </div>
                )}
              </CardContent>
            </Card>
          </div>
        )}
      </main>

      {/* Social ban confirmation */}
      <Dialog open={!!banDialog.user} onOpenChange={(open) => !open && setBanDialog({ user: null, reason: "" })}>
        <DialogContent className="bg-[#0c0c3f] border-[#20205a]">
          <DialogHeader>
            <DialogTitle className="text-[#f5f7ff]">
              Social ban {banDialog.user?.first_name} {banDialog.user?.last_name}?
            </DialogTitle>
            <DialogDescription className="text-[#9a9fc4]">
              They will not be able to like, comment, post, send messages, or send friend requests. They can still
              sign in, browse the site, and manage their studio bookings.
            </DialogDescription>
          </DialogHeader>
          <div>
            <label className="text-sm text-[#f5f7ff]">Reason (optional, internal)</label>
            <Textarea
              value={banDialog.reason}
              onChange={(e) => setBanDialog({ ...banDialog, reason: e.target.value })}
              placeholder="e.g. Repeated harassment in comments"
              className="mt-1.5 bg-[#05052d] border-[#20205a] text-[#f5f7ff]"
            />
          </div>
          <DialogFooter>
            <Button
              variant="outline"
              className="border-[#20205a] text-[#f5f7ff] bg-transparent hover:bg-[#20205a]/30"
              onClick={() => setBanDialog({ user: null, reason: "" })}
            >
              Cancel
            </Button>
            <Button
              className="bg-red-600 hover:bg-red-700 text-white"
              onClick={handleApplyBan}
              disabled={banSaving}
            >
              {banSaving ? "Applying..." : "Apply social ban"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Upload Song Modal */}
      <UploadSongModal open={uploadSongOpen} onOpenChange={setUploadSongOpen} />

      <Footer />
    </div>
  )
}
