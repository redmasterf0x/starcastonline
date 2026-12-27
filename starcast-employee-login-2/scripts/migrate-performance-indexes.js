require("dotenv").config({ path: ".env.local" })
const { Pool } = require("pg")

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: process.env.DATABASE_URL?.includes("localhost") ? false : { rejectUnauthorized: false },
})

async function run() {
  const client = await pool.connect()
  try {
    console.log("Applying performance & uniqueness indexes...")

    const statements = [
      // Ticketing hot paths
      `CREATE INDEX IF NOT EXISTS idx_band_events_status_date ON band_events (status, event_date DESC);`,
      `CREATE INDEX IF NOT EXISTS idx_band_events_escrow_status ON band_events (escrow_status, escrow_release_date);`,
      `CREATE INDEX IF NOT EXISTS idx_band_events_owner_user ON band_events (owner_user_id);`,
      `CREATE INDEX IF NOT EXISTS idx_band_ticket_orders_event_status ON band_ticket_orders (event_id, status);`,
      `CREATE INDEX IF NOT EXISTS idx_band_ticket_orders_stripe_session ON band_ticket_orders (stripe_session_id);`,
      `CREATE INDEX IF NOT EXISTS idx_band_ticket_orders_buyer_user ON band_ticket_orders (buyer_user_id);`,
      `CREATE INDEX IF NOT EXISTS idx_band_ticket_instances_event_num ON band_ticket_instances (event_id, ticket_number);`,
      `CREATE INDEX IF NOT EXISTS idx_band_ticket_instances_order ON band_ticket_instances (order_id);`,
      `CREATE INDEX IF NOT EXISTS idx_band_ticket_instances_redeemed ON band_ticket_instances (redeemed_event_id);`,
      `CREATE INDEX IF NOT EXISTS idx_band_event_scanners_event_user ON band_event_scanners (event_id, user_id);`,

      // Social / Community / Notifications hot paths
      `CREATE INDEX IF NOT EXISTS idx_notifications_recipient_read ON notifications (recipient_profile_id, is_read, created_at DESC);`,
      `CREATE INDEX IF NOT EXISTS idx_community_posts_category_created ON community_posts (category, created_at DESC);`,
      `CREATE INDEX IF NOT EXISTS idx_post_comments_post_created ON post_comments (post_id, created_at ASC);`,
      `CREATE INDEX IF NOT EXISTS idx_messages_participants ON messages (sender_id, receiver_id, created_at DESC);`,
      `CREATE INDEX IF NOT EXISTS idx_inbox_messages_resend_id ON inbox_messages (resend_id);`,

      // Deduplicate any historical duplicate poll votes before adding unique constraint
      `DELETE FROM community_poll_votes a USING community_poll_votes b
       WHERE a.ctid < b.ctid AND a.post_id = b.post_id AND a.user_id = b.user_id;`,
      `CREATE UNIQUE INDEX IF NOT EXISTS idx_community_poll_votes_unique ON community_poll_votes (post_id, user_id);`,
    ]

    for (const stmt of statements) {
      await client.query(stmt)
    }

    console.log(`Done! Applied ${statements.length} index / integrity statements cleanly.`)
  } finally {
    client.release()
    await pool.end()
  }
}

run().catch((err) => {
  console.error("Index migration failed:", err)
  process.exit(1)
})
