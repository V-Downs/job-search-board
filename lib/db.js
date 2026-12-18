// One Postgres path for every host: Vercel (with Neon), Render, DigitalOcean, or your own machine.
import pg from 'pg'

export const hasDatabase = () => Boolean(process.env.DATABASE_URL)

// Same rules as libpq's sslmode. Hosts on a private network (Render internal URLs, localhost)
// skip TLS unless asked. Anything else is encrypted; the certificate is only checked for verify-ca / verify-full,
// because several managed databases use their own certificate authority.
export function sslFor(urlString) {
  let url
  try { url = new URL(urlString) } catch { return false }
  const mode = (url.searchParams.get('sslmode') || process.env.PGSSLMODE || '').toLowerCase()
  if (mode === 'disable') return false
  if (mode === 'verify-full' || mode === 'verify-ca') return { rejectUnauthorized: true }
  const host = url.hostname
  const privateHost = host === 'localhost' || host === '127.0.0.1' || host === '::1' || !host.includes('.') || host.endsWith('.internal')
  if (privateHost && !mode) return false
  return { rejectUnauthorized: false }
}

let pool = null
export function getPool() {
  if (!pool) {
    const url = new URL(process.env.DATABASE_URL)
    url.searchParams.delete('sslmode') // we set ssl ourselves, above
    pool = new pg.Pool({ connectionString: url.toString(), ssl: sslFor(process.env.DATABASE_URL), max: Number(process.env.PG_POOL_MAX) || 5, idleTimeoutMillis: 10000, connectionTimeoutMillis: 8000 })
    pool.on('error', (e) => console.error('Idle database connection error:', e.message))
  }
  return pool
}
export const closePool = async () => { if (pool) { await pool.end(); pool = null } }

// sql`SELECT * FROM leads WHERE id = ${id}` -> rows. Values are always sent as parameters.
export function getSql() {
  const p = getPool()
  return (strings, ...values) => {
    let text = strings[0]
    for (let i = 0; i < values.length; i++) text += '$' + (i + 1) + strings[i + 1]
    return p.query(text, values).then((r) => r.rows)
  }
}
