require("dotenv").config({ path: ".env.local" })
const { Pool } = require("pg")

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: process.env.DATABASE_URL?.includes("localhost") ? false : { rejectUnauthorized: false },
})

async function run() {
  const client = await pool.connect()
  try {
    console.log("Applying recurring flex ticket schema updates...")
    await client.query(`
      ALTER TABLE band_events
        ADD COLUMN IF NOT EXISTS recurrence_series_id uuid;
    `)
    await client.query(`
      CREATE INDEX IF NOT EXISTS idx_band_events_recurrence_series
        ON band_events (recurrence_series_id);
    `)
    await client.query(`
      ALTER TABLE band_ticket_orders
        ADD COLUMN IF NOT EXISTS selected_occurrence_date timestamptz;
    `)
    await client.query(`
      ALTER TABLE band_ticket_instances
        ADD COLUMN IF NOT EXISTS intended_event_date timestamptz;
    `)
    await client.query(`
      ALTER TABLE band_ticket_instances
        ADD COLUMN IF NOT EXISTS redeemed_event_id uuid;
    `)

    // Backfill recurrence_series_id for all existing recurring events so past & current
    // occurrences of the same repeating show (e.g. StarCast Live) share one series ID.
    const { rows: recurringRows } = await client.query(`
      SELECT id, title, owner_user_id, band_id, recurrence_frequency, recurrence_series_id, created_at
      FROM band_events
      WHERE recurrence_frequency IN ('weekly', 'monthly', 'yearly')
      ORDER BY created_at ASC
    `)

    const seriesByKey = new Map()
    for (const row of recurringRows) {
      const key = `${(row.title || "").trim().toLowerCase()}|${row.owner_user_id || ""}|${row.band_id || ""}|${row.recurrence_frequency}`
      if (row.recurrence_series_id && !seriesByKey.has(key)) {
        seriesByKey.set(key, row.recurrence_series_id)
      }
    }

    let updated = 0
    for (const row of recurringRows) {
      const key = `${(row.title || "").trim().toLowerCase()}|${row.owner_user_id || ""}|${row.band_id || ""}|${row.recurrence_frequency}`
      let seriesId = seriesByKey.get(key)
      if (!seriesId) {
        seriesId = row.id
        seriesByKey.set(key, seriesId)
      }
      if (row.recurrence_series_id !== seriesId) {
        await client.query(
          `UPDATE band_events SET recurrence_series_id = $1 WHERE id = $2`,
          [seriesId, row.id]
        )
        updated++
      }
    }

    console.log(`Migration complete! Backfilled recurrence_series_id on ${updated} recurring event row(s).`)
  } finally {
    client.release()
    await pool.end()
  }
}

run().catch((err) => {
  console.error("Migration failed:", err)
  process.exit(1)
})
