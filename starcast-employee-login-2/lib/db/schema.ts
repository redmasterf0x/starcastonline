import {
  pgTable,
  text,
  timestamp,
  boolean,
  integer,
  numeric,
  jsonb,
  uuid,
  serial,
  varchar,
  uniqueIndex,
} from "drizzle-orm/pg-core"

// --- Better Auth required tables -------------------------------------------

export const user = pgTable("user", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  email: text("email").notNull().unique(),
  emailVerified: boolean("emailVerified").notNull().default(false),
  image: text("image"),
  // Optional SMS verification (Better Auth phoneNumber plugin)
  phoneNumber: text("phoneNumber").unique(),
  phoneNumberVerified: boolean("phoneNumberVerified").notNull().default(false),
  createdAt: timestamp("createdAt").notNull().defaultNow(),
  updatedAt: timestamp("updatedAt").notNull().defaultNow(),
})

export const session = pgTable("session", {
  id: text("id").primaryKey(),
  expiresAt: timestamp("expiresAt").notNull(),
  token: text("token").notNull().unique(),
  createdAt: timestamp("createdAt").notNull().defaultNow(),
  updatedAt: timestamp("updatedAt").notNull().defaultNow(),
  ipAddress: text("ipAddress"),
  userAgent: text("userAgent"),
  userId: text("userId").notNull().references(() => user.id, { onDelete: "cascade" }),
})

export const account = pgTable("account", {
  id: text("id").primaryKey(),
  accountId: text("accountId").notNull(),
  providerId: text("providerId").notNull(),
  userId: text("userId").notNull().references(() => user.id, { onDelete: "cascade" }),
  issuer: text("issuer"),
  accessToken: text("accessToken"),
  refreshToken: text("refreshToken"),
  idToken: text("idToken"),
  accessTokenExpiresAt: timestamp("accessTokenExpiresAt"),
  refreshTokenExpiresAt: timestamp("refreshTokenExpiresAt"),
  scope: text("scope"),
  password: text("password"),
  createdAt: timestamp("createdAt").notNull().defaultNow(),
  updatedAt: timestamp("updatedAt").notNull().defaultNow(),
})

export const verification = pgTable("verification", {
  id: text("id").primaryKey(),
  identifier: text("identifier").notNull(),
  value: text("value").notNull(),
  expiresAt: timestamp("expiresAt").notNull(),
  createdAt: timestamp("createdAt").defaultNow(),
  updatedAt: timestamp("updatedAt").defaultNow(),
})

// --- App tables ------------------------------------------------------------

export const profiles = pgTable("profiles", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: text("userId").notNull(),
  email: text("email").notNull(),
  // Unique handle powering /u/<username>. Case-insensitively unique.
  username: text("username"),
  firstName: text("first_name").notNull().default(""),
  lastName: text("last_name").notNull().default(""),
  phone: text("phone"),
  phoneVerified: boolean("phone_verified").notNull().default(false),
  bio: text("bio"),
  location: text("location"),
  website: text("website"),
  profilePic: text("profile_pic"),
  interests: jsonb("interests").default([]),
  // False until the new member finishes the onboarding wizard.
  onboardingCompleted: boolean("onboarding_completed").notNull().default(false),
  // Social ban: blocks liking, commenting, posting, DMs and friend requests
  // while still allowing the member to browse and manage bookings.
  socialBanned: boolean("social_banned").notNull().default(false),
  socialBanReason: text("social_ban_reason"),
  socialBannedAt: timestamp("social_banned_at", { withTimezone: true }),
  socialBannedBy: text("social_banned_by"),
  role: text("role").notNull().default("user"),
  isEmployee: boolean("is_employee").notNull().default(false),
  isAdmin: boolean("is_admin").notNull().default(false),
  canWriteArticles: boolean("can_write_articles").notNull().default(false),
  canManageCalendar: boolean("can_manage_calendar").notNull().default(false),
  hourlyRate: numeric("hourly_rate", { precision: 10, scale: 2 }),
  stripeAccountId: text("stripe_account_id"),
  stripeAccountStatus: text("stripe_account_status"),
  // User-level Ticket Seller Central approval ('none' | 'applied' | 'approved' | 'rejected')
  ticketingStatus: text("ticketing_status").notNull().default("none"),
  ticketingApplicationNotes: text("ticketing_application_notes"),
  ticketingAppliedAt: timestamp("ticketing_applied_at", { withTimezone: true }),
  ticketingApprovedAt: timestamp("ticketing_approved_at", { withTimezone: true }),
  sellerOrganizerName: text("seller_organizer_name"),
  staffEmail: text("staff_email"),
  equippedFrame: text("equipped_frame").notNull().default("none"),
  equippedBanner: text("equipped_banner").notNull().default("cosmic-grid"),
  bonusXp: integer("bonus_xp").notNull().default(0),
  createdAt: timestamp("created_at").notNull().defaultNow(),
})

/** Short-lived SMS codes used by the onboarding phone verification step. */
export const phoneVerifications = pgTable("phone_verifications", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: text("user_id").notNull(),
  phone: text("phone").notNull(),
  code: text("code").notNull(),
  attempts: integer("attempts").notNull().default(0),
  consumed: boolean("consumed").notNull().default(false),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
})

export const articles = pgTable("articles", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: text("userId").notNull(),
  authorId: uuid("author_id"),
  title: text("title").notNull(),
  subtitle: text("subtitle"),
  excerpt: text("excerpt"),
  externalLink: text("external_link"),
  tags: jsonb("tags").default([]),
  featured: boolean("featured").notNull().default(false),
  images: jsonb("images").default([]),
  slug: text("slug"),
  content: text("content").notNull().default(""),
  thumbnailUrl: text("thumbnail_url"),
  links: jsonb("links").default([]),
  approved: boolean("approved").notNull().default(false),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  approvedAt: timestamp("approved_at"),
})

export const articleLikes = pgTable("article_likes", {
  id: uuid("id").primaryKey().defaultRandom(),
  articleId: uuid("article_id").notNull(),
  userId: text("userId").notNull(),
  createdAt: timestamp("created_at").notNull().defaultNow(),
}, (table) => [
  uniqueIndex("idx_article_likes_unique").on(table.articleId, table.userId),
])

export const savedArticles = pgTable("saved_articles", {
  id: uuid("id").primaryKey().defaultRandom(),
  articleId: uuid("article_id").notNull(),
  userId: text("userId").notNull(),
  createdAt: timestamp("created_at").notNull().defaultNow(),
}, (table) => [
  uniqueIndex("idx_saved_articles_unique").on(table.articleId, table.userId),
])

export const communityCategories = pgTable("community_categories", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: text("name").notNull(),
  slug: text("slug").notNull(),
  icon: text("icon").default("💬"),
  // Each show has a "general" and a "community" topic. These columns tag a
  // category with its show so the community feed can group topics by show.
  showId: text("show_id"),
  showTitle: text("show_title"),
  topic: text("topic"), // "general" | "community"
  createdAt: timestamp("created_at").notNull().defaultNow(),
})

export const communityPosts = pgTable("community_posts", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: text("userId").notNull(),
  authorId: uuid("author_id"),
  categoryId: uuid("category_id"),
  category: text("category"),
  title: text("title").notNull(),
  content: text("content").notNull().default(""),
  images: jsonb("images").default([]),
  pollData: jsonb("poll_data"),
  pinned: boolean("pinned").notNull().default(false),
  upvoteCount: integer("upvote_count").notNull().default(0),
  createdAt: timestamp("created_at").notNull().defaultNow(),
})

export const postStars = pgTable("post_stars", {
  id: uuid("id").primaryKey().defaultRandom(),
  postId: uuid("post_id").notNull(),
  userId: text("userId").notNull(),
  reactionType: text("reaction_type").notNull().default("love"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
}, (table) => [
  uniqueIndex("idx_post_stars_unique").on(table.postId, table.userId),
])

export const postComments = pgTable("post_comments", {
  id: uuid("id").primaryKey().defaultRandom(),
  postId: uuid("post_id").notNull(),
  userId: text("userId").notNull(),
  parentCommentId: uuid("parent_comment_id"),
  content: text("content").notNull(),
  createdAt: timestamp("created_at").notNull().defaultNow(),
})

export const commentStars = pgTable("comment_stars", {
  id: uuid("id").primaryKey().defaultRandom(),
  commentId: uuid("comment_id").notNull(),
  userId: text("userId").notNull(),
  reactionType: text("reaction_type").notNull().default("love"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
}, (table) => [
  uniqueIndex("idx_comment_stars_unique").on(table.commentId, table.userId),
])

export const communityPollVotes = pgTable("community_poll_votes", {
  id: uuid("id").primaryKey().defaultRandom(),
  postId: uuid("post_id").notNull(),
  optionId: text("option_id").notNull(),
  userId: text("user_id").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
})

export const friendships = pgTable("friendships", {
  id: uuid("id").primaryKey().defaultRandom(),
  requesterId: text("requester_id").notNull(),
  addresseeId: text("addressee_id").notNull(),
  status: text("status").notNull().default("pending"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
})

export const messages = pgTable("messages", {
  id: uuid("id").primaryKey().defaultRandom(),
  senderId: text("sender_id").notNull(),
  receiverId: text("receiver_id").notNull(),
  content: text("content").notNull(),
  read: boolean("read").notNull().default(false),
  createdAt: timestamp("created_at").notNull().defaultNow(),
})

export const inboxMessages = pgTable("inbox_messages", {
  id: uuid("id").primaryKey().defaultRandom(),
  resendId: text("resend_id"),
  fromEmail: text("from_email"),
  fromName: text("from_name"),
  toEmail: text("to_email"),
  subject: text("subject"),
  body: text("body"),
  textBody: text("text_body"),
  htmlBody: text("html_body"),
  isRead: boolean("is_read").notNull().default(false),
  status: text("status").notNull().default("unread"),
  staffProfileId: uuid("staff_profile_id"),
  repliedAt: timestamp("replied_at"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
})

export const productions = pgTable("productions", {
  id: uuid("id").primaryKey().defaultRandom(),
  title: text("title").notNull(),
  description: text("description"),
  startDate: timestamp("start_date"),
  endDate: timestamp("end_date"),
  location: text("location"),
  status: text("status").notNull().default("scheduled"),
  isRecurring: boolean("is_recurring").notNull().default(false),
  recurrenceFrequency: text("recurrence_frequency"),
  recurrenceEndDate: timestamp("recurrence_end_date"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
})

export const productionCrew = pgTable("production_crew", {
  id: uuid("id").primaryKey().defaultRandom(),
  productionId: uuid("production_id").notNull(),
  userId: text("userId").notNull(),
  role: text("role"),
  notifiedAt: timestamp("notified_at"),
  reminderSentAt: timestamp("reminder_sent_at"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
})

export const productionRequests = pgTable("production_requests", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: text("userId").notNull(),
  title: text("title"),
  description: text("description"),
  requestedDate: timestamp("requested_date"),
  location: text("location"),
  status: text("status").notNull().default("pending"),
  isRecurring: boolean("is_recurring").notNull().default(false),
  recurrenceFrequency: text("recurrence_frequency"),
  recurrenceEndDate: timestamp("recurrence_end_date"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
})

export const timesheets = pgTable("timesheets", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: text("userId").notNull(),
  periodStart: text("period_start"),
  periodEnd: text("period_end"),
  weekStart: text("week_start"),
  hours: jsonb("hours").default({}),
  totalHours: numeric("total_hours", { precision: 10, scale: 2 }),
  submitted: boolean("submitted").notNull().default(false),
  status: text("status").notNull().default("draft"),
  submittedAt: timestamp("submitted_at"),
  approvedAt: timestamp("approved_at"),
  payoutId: uuid("payout_id"),
  payoutAmountCents: integer("payout_amount_cents"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
})

export const payouts = pgTable("payouts", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: text("userId").notNull(),
  timesheetId: uuid("timesheet_id"),
  amount: numeric("amount", { precision: 10, scale: 2 }),
  amountCents: integer("amount_cents"),
  hours: numeric("hours", { precision: 10, scale: 2 }),
  hourlyRate: numeric("hourly_rate", { precision: 10, scale: 2 }),
  periodStart: text("period_start"),
  periodEnd: text("period_end"),
  status: text("status").notNull().default("pending"),
  stripeTransferId: text("stripe_transfer_id"),
  approvedBy: text("approved_by"),
  approvedAt: timestamp("approved_at"),
  paidAt: timestamp("paid_at"),
  notes: text("notes"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
})

export const sponsors = pgTable("sponsors", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: text("user_id"),
  packageId: text("package_id"),
  packageName: text("package_name"),
  amountCents: integer("amount_cents"),
  companyName: text("company_name"),
  companyEmail: text("company_email"),
  contactName: text("contact_name"),
  contactPhone: text("contact_phone"),
  websiteUrl: text("website_url"),
  socialFacebook: text("social_facebook"),
  socialInstagram: text("social_instagram"),
  socialTwitter: text("social_twitter"),
  socialLinkedin: text("social_linkedin"),
  commercialUrl: text("commercial_url"),
  logoUrl: text("logo_url"),
  stripeSessionId: text("stripe_session_id"),
  stripeSubscriptionId: text("stripe_subscription_id"),
  stripeCustomerId: text("stripe_customer_id"),
  tier: text("tier"),
  name: text("name").notNull().default(""),
  status: text("status").notNull().default("active"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
})

// --- Studio booking system -------------------------------------------------

export const bands = pgTable("bands", {
  id: uuid("id").primaryKey().defaultRandom(),
  ownerUserId: text("owner_user_id").notNull(),
  name: text("name").notNull(),
  // Page kind: "band" (group) or "artist" (solo). Controls labels/copy.
  type: text("type").notNull().default("band"),
  // URL identifier for the public page at /bands/<slug>. Unique.
  slug: text("slug"),
  // Public pages are shareable at /bands/<slug> when true.
  isPublic: boolean("is_public").notNull().default(true),
  genre: text("genre"),
  bio: text("bio"),
  contactEmail: text("contact_email"),
  contactPhone: text("contact_phone"),
  logoUrl: text("logo_url"),
  bannerUrl: text("banner_url"),
  links: jsonb("links").default([]),
  hasActivePass: boolean("has_active_pass").notNull().default(false),
  passExpiresAt: timestamp("pass_expires_at", { withTimezone: true }),
  youtubeAgreementSigned: boolean("youtube_agreement_signed").notNull().default(false),
  youtubeAgreementSignedAt: timestamp("youtube_agreement_signed_at", { withTimezone: true }),
  // Ticketing & Stripe Connect fields
  ticketingStatus: text("ticketing_status").notNull().default("none"), // 'none' | 'applied' | 'approved' | 'rejected'
  ticketingApplicationNotes: text("ticketing_application_notes"),
  ticketingAppliedAt: timestamp("ticketing_applied_at", { withTimezone: true }),
  stripeAccountId: text("stripe_account_id"),
  stripeAccountStatus: text("stripe_account_status").notNull().default("not_connected"), // 'not_connected' | 'onboarding' | 'active'
  // Music Catalog & Streaming Discography
  musicCatalogEnabled: boolean("music_catalog_enabled").notNull().default(false),
  musicCatalogTitle: text("music_catalog_title").default("Original Music & Tracks"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
})
export const bandLinks = pgTable('band_links', {
  id: serial('id').primaryKey(),
  bandId: uuid('band_id')
    .references(() => bands.id, { onDelete: 'cascade' })
    .notNull(),
  label: varchar('label', { length: 255 }).notNull(),
  url: varchar('url', { length: 1024 }).notNull(),
  icon: varchar('icon', { length: 255 }), // optional icon name
  position: integer('position').default(0), // ordering
  createdAt: timestamp('created_at').defaultNow(),
  updatedAt: timestamp('updated_at').defaultNow().$onUpdate(() => new Date()),
});

export const bandPosts = pgTable("band_posts", {
  id: uuid("id").primaryKey().defaultRandom(),
  bandId: uuid("band_id").notNull(),
  authorUserId: text("author_user_id").notNull(),
  content: text("content").notNull().default(""),
  postType: text("post_type").notNull().default("text"), // 'text' | 'image' | 'audio' | 'album'
  images: jsonb("images").default([]),
  audioTracks: jsonb("audio_tracks").default([]), // array of { id, title, audioUrl, durationSeconds, artistName, producer, coverArtUrl, allowDownload, slug }
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
})

// A user following a band's page. Followers see the band's posts surfaced in
// the Community "Bands" tab feed without having to visit the page directly.
export const bandFollows = pgTable("band_follows", {
  id: uuid("id").primaryKey().defaultRandom(),
  bandId: uuid("band_id").notNull(),
  userId: text("user_id").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => [
  uniqueIndex("idx_band_follows_unique").on(table.bandId, table.userId),
])

export const bandPostComments = pgTable("band_post_comments", {
  id: uuid("id").primaryKey().defaultRandom(),
  postId: uuid("post_id").notNull(),
  bandId: uuid("band_id").notNull(),
  userId: text("user_id").notNull(),
  content: text("content").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
})

export const bookings = pgTable("bookings", {
  id: uuid("id").primaryKey().defaultRandom(),
  bandId: uuid("band_id").notNull(),
  createdByUserId: text("created_by_user_id").notNull(),
  title: text("title"),
  startsAt: timestamp("starts_at", { withTimezone: true }).notNull(),
  endsAt: timestamp("ends_at", { withTimezone: true }).notNull(),
  // requested | confirmed | checked_in | completed | cancelled
  status: text("status").notNull().default("requested"),
  // Rate snapshot: the price at time of booking, so past bookings never change
  // when the studio's default rate is later adjusted.
  hourlyRateCharged: numeric("hourly_rate_charged", { precision: 10, scale: 2 }).notNull().default("0"),
  hours: numeric("hours", { precision: 6, scale: 2 }).notNull().default("0"),
  totalAmount: numeric("total_amount", { precision: 10, scale: 2 }).notNull().default("0"),
  notes: text("notes"),
  checkedInAt: timestamp("checked_in_at", { withTimezone: true }),
  checkedOutAt: timestamp("checked_out_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
})

export const payments = pgTable("payments", {
  id: uuid("id").primaryKey().defaultRandom(),
  bookingId: uuid("booking_id"),
  bandId: uuid("band_id").notNull(),
  loggedByUserId: text("logged_by_user_id").notNull(),
  amount: numeric("amount", { precision: 10, scale: 2 }).notNull().default("0"),
  // cash | venmo | paypal | stripe | other
  method: text("method").notNull().default("cash"),
  // pending | paid | refunded | void
  status: text("status").notNull().default("pending"),
  // booking | pass | other
  kind: text("kind").notNull().default("booking"),
  paidAt: timestamp("paid_at", { withTimezone: true }),
  note: text("note"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
})

export const uploadedBlobs = pgTable("uploaded_blobs", {
  pathname: text("pathname").primaryKey(),
  contentType: text("content_type").notNull().default("application/octet-stream"),
  data: text("data").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
})

// --- Band Ticketing & Events System -----------------------------------------

export const bandEvents = pgTable("band_events", {
  id: uuid("id").primaryKey().defaultRandom(),
  bandId: uuid("band_id").references(() => bands.id, { onDelete: "cascade" }),
  ownerUserId: text("owner_user_id"),
  organizerName: text("organizer_name"),
  title: text("title").notNull(),
  description: text("description"),
  venueName: text("venue_name").notNull(),
  venueAddress: text("venue_address"),
  eventDate: timestamp("event_date", { withTimezone: true }).notNull(),
  eventEndDate: timestamp("event_end_date", { withTimezone: true }),
  doorsOpenTime: text("doors_open_time"), // e.g. "7:00 PM"
  startTime: text("start_time"), // e.g. "8:00 PM"
  priceCents: integer("price_cents").notNull().default(0),
  totalInventory: integer("total_inventory").notNull().default(20),
  remainingInventory: integer("remaining_inventory").notNull().default(20),
  // Admin-only VIP tier with Table Bar Service & Food Service
  vipEnabled: boolean("vip_enabled").notNull().default(false),
  vipPriceCents: integer("vip_price_cents").notNull().default(0),
  vipTotalInventory: integer("vip_total_inventory").notNull().default(0),
  vipRemainingInventory: integer("vip_remaining_inventory").notNull().default(0),
  vipTableBarService: boolean("vip_table_bar_service").notNull().default(true),
  vipFoodService: boolean("vip_food_service").notNull().default(true),
  vipPerksNote: text("vip_perks_note"),
  ageRestriction: text("age_restriction").default("All Ages"), // "All Ages" | "18+" | "21+"
  flyerUrl: text("flyer_url"),
  recurrenceFrequency: text("recurrence_frequency"), // null/'one_time' | 'weekly' | 'monthly' | 'yearly'
  recurrenceSeriesId: uuid("recurrence_series_id"), // links all occurrences of a repeating event so flex tickets work any week
  customLinks: jsonb("custom_links").$type<Array<{ title: string; url: string }>>().default([]),
  // draft | active | sold_out | past | cancelled
  status: text("status").notNull().default("active"),
  // Escrow protection: held until 24 hours after the event
  // held | released | refunded
  escrowStatus: text("escrow_status").notNull().default("held"),
  escrowReleaseDate: timestamp("escrow_release_date", { withTimezone: true }),
  stripeProductId: text("stripe_product_id"),
  stripePriceId: text("stripe_price_id"),
  stripeTransferId: text("stripe_transfer_id"),
  platformFeeCents: integer("platform_fee_cents").notNull().default(0),
  platformEscrowStatus: text("platform_escrow_status").notNull().default("held"), // held | released
  platformTransferId: text("platform_transfer_id"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
})

export const bandTicketOrders = pgTable("band_ticket_orders", {
  id: uuid("id").primaryKey().defaultRandom(),
  eventId: uuid("event_id")
    .references(() => bandEvents.id, { onDelete: "cascade" })
    .notNull(),
  bandId: uuid("band_id").references(() => bands.id, { onDelete: "cascade" }),
  buyerUserId: text("buyer_user_id"),
  buyerEmail: text("buyer_email").notNull(),
  buyerName: text("buyer_name").notNull(),
  ticketTier: text("ticket_tier").notNull().default("general"), // "general" | "vip"
  selectedOccurrenceDate: timestamp("selected_occurrence_date", { withTimezone: true }),
  quantity: integer("quantity").notNull().default(1),
  unitPriceCents: integer("unit_price_cents").notNull().default(0),
  totalCents: integer("total_cents").notNull().default(0),
  platformFeeCents: integer("platform_fee_cents").notNull().default(0),
  stripeSessionId: text("stripe_session_id"),
  stripePaymentIntentId: text("stripe_payment_intent_id"),
  // pending | paid | refunded | cancelled
  status: text("status").notNull().default("pending"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
})

export const bandTicketInstances = pgTable("band_ticket_instances", {
  id: uuid("id").primaryKey().defaultRandom(),
  orderId: uuid("order_id")
    .references(() => bandTicketOrders.id, { onDelete: "cascade" })
    .notNull(),
  eventId: uuid("event_id")
    .references(() => bandEvents.id, { onDelete: "cascade" })
    .notNull(),
  bandId: uuid("band_id").references(() => bands.id, { onDelete: "cascade" }),
  ticketNumber: integer("ticket_number").notNull(), // e.g. 1 of 20
  ticketTier: text("ticket_tier").notNull().default("general"), // "general" | "vip"
  intendedEventDate: timestamp("intended_event_date", { withTimezone: true }),
  redeemedEventId: uuid("redeemed_event_id"),
  qrToken: text("qr_token").notNull().unique(), // Secure UUID token for verification & QR code
  holderName: text("holder_name").notNull(),
  holderEmail: text("holder_email").notNull(),
  // valid | checked_in | refunded | cancelled
  status: text("status").notNull().default("valid"),
  checkedInAt: timestamp("checked_in_at", { withTimezone: true }),
  checkedInByUserId: text("checked_in_by_user_id"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
})

export const bandEventScanners = pgTable("band_event_scanners", {
  id: uuid("id").primaryKey().defaultRandom(),
  eventId: uuid("event_id")
    .references(() => bandEvents.id, { onDelete: "cascade" })
    .notNull(),
  userId: text("user_id").notNull(),
  email: text("email").notNull(),
  addedByUserId: text("added_by_user_id").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
})

// --- Community & Social Notifications ---------------------------------------

export const notifications = pgTable("notifications", {
  id: uuid("id").primaryKey().defaultRandom(),
  recipientProfileId: uuid("recipient_profile_id")
    .references(() => profiles.id, { onDelete: "cascade" })
    .notNull(),
  actorProfileId: uuid("actor_profile_id")
    .references(() => profiles.id, { onDelete: "cascade" })
    .notNull(),
  type: text("type").notNull(), // 'friend_request' | 'friend_accepted' | 'post_star' | 'post_comment' | 'comment_reply' | 'comment_on_your_post' | 'comment_star' | 'mention' | 'band_post'
  postId: uuid("post_id"),
  commentId: uuid("comment_id"),
  friendshipId: uuid("friendship_id"),
  postTitle: text("post_title"),
  snippet: text("snippet"),
  isRead: boolean("is_read").notNull().default(false),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
})

// --- Band Music Catalog & Track Streaming -----------------------------------

export const bandTracks = pgTable("band_tracks", {
  id: uuid("id").primaryKey().defaultRandom(),
  bandId: uuid("band_id")
    .references(() => bands.id, { onDelete: "cascade" })
    .notNull(),
  title: text("title").notNull(),
  slug: text("slug").unique(),
  artistName: text("artist_name"),
  producer: text("producer"),
  featuredArtists: text("featured_artists"),
  audioUrl: text("audio_url").notNull(),
  durationSeconds: integer("duration_seconds").default(0),
  albumName: text("album_name"),
  coverArtUrl: text("cover_art_url"),
  releaseYear: text("release_year"),
  genre: text("genre"),
  description: text("description"),
  lyrics: text("lyrics"),
  allowDownload: boolean("allow_download").notNull().default(true),
  playCount: integer("play_count").notNull().default(0),
  position: integer("position").notNull().default(0),
  // Audio Magic / Fingerprinting & Copyright Compliance
  audioHash: text("audio_hash"),
  fingerprint: text("fingerprint"),
  fingerprintAlgorithm: text("fingerprint_algorithm").default("starcast-spectral-v1"),
  copyrightStatus: text("copyright_status").notNull().default("clean"),
  copyrightDetails: jsonb("copyright_details").default({}),
  proofOfMasterHash: text("proof_of_master_hash"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
})

export const trackComments = pgTable("track_comments", {
  id: uuid("id").primaryKey().defaultRandom(),
  trackId: uuid("track_id")
    .references(() => bandTracks.id, { onDelete: "cascade" })
    .notNull(),
  userId: text("user_id").notNull(),
  authorName: text("author_name").notNull(),
  authorAvatar: text("author_avatar"),
  content: text("content").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
})

export const trackLikes = pgTable("track_likes", {
  id: uuid("id").primaryKey().defaultRandom(),
  trackId: uuid("track_id")
    .references(() => bandTracks.id, { onDelete: "cascade" })
    .notNull(),
  userId: text("user_id").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => [
  uniqueIndex("idx_track_likes_unique").on(table.trackId, table.userId),
])

export const albumLikes = pgTable("album_likes", {
  id: uuid("id").primaryKey().defaultRandom(),
  bandId: uuid("band_id")
    .references(() => bands.id, { onDelete: "cascade" })
    .notNull(),
  albumName: text("album_name").notNull(),
  userId: text("user_id").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => [
  uniqueIndex("idx_album_likes_unique").on(table.bandId, table.albumName, table.userId),
])

export const inboundEmails = pgTable("inbound_emails", {
  id: uuid("id").primaryKey().defaultRandom(),
  sender: text("sender").notNull(),
  subject: text("subject"),
  textBody: text("text_body"),
  htmlBody: text("html_body"),
  status: text("status").notNull().default("unread"), // unread, read, archived
  receivedAt: timestamp("received_at", { withTimezone: true }).notNull().defaultNow(),
})
