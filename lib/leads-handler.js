// The /api/leads endpoint. It is a factory so tests can hand it any SQL client with the same shape.
import { randomUUID } from 'node:crypto'
import { isAuthed, configured, passwordProblem } from './auth.js'

export const STAGES = ['leads', 'waiting', 'scheduled', 'interviewing', 'closed']
const MAX = { company: 200, person: 200, role: 300, source: 100, next: 500, when: 200, notes: 4000 }
const TEXT_FIELDS = ['company', 'person', 'role', 'source', 'next', 'when', 'notes']

const str = (v, n) => (typeof v === 'string' ? v : v == null ? '' : String(v)).replace(/\u0000/g, '').trim().slice(0, n)
const pos32 = (v) => (Number.isFinite(v) ? Math.max(0, Math.min(2147483000, Math.trunc(v))) : 0)
const AT = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/

// Turn whatever came in into a safe, complete lead. Returns null when it has neither a company nor a person.
export function clean(input, base = {}) {
  const src = { ...base, ...input }
  const out = {}
  for (const k of TEXT_FIELDS) out[k] = str(src[k], MAX[k])
  out.status = STAGES.includes(src.status) ? src.status : 'leads'
  const at = str(src.at, 16)
  out.at = AT.test(at) ? at : ''
  if (!out.company && !out.person) return null
  return out
}

const ID = /^[A-Za-z0-9_-]{1,64}$/
const newId = () => 'l' + randomUUID().replace(/-/g, '').slice(0, 14)

const toClient = (r) => ({ id: r.id, company: r.company, person: r.person, role: r.role, status: r.status, source: r.source, next: r.next, at: r.at, when: r.when_text, notes: r.notes, pos: r.pos })

export function makeLeadsHandler({ getSql, hasDatabase }) {
  let ready = null
  const ensure = () => (ready ||= (async () => {
    const sql = getSql()
    await sql`CREATE TABLE IF NOT EXISTS leads (
      id text PRIMARY KEY, company text NOT NULL DEFAULT '', person text NOT NULL DEFAULT '', role text NOT NULL DEFAULT '',
      status text NOT NULL DEFAULT 'leads', source text NOT NULL DEFAULT '', next text NOT NULL DEFAULT '',
      at text NOT NULL DEFAULT '', when_text text NOT NULL DEFAULT '', notes text NOT NULL DEFAULT '',
      pos integer NOT NULL DEFAULT 0, created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now())`
    await sql`CREATE INDEX IF NOT EXISTS leads_status_pos ON leads (status, pos)`
  })().catch((e) => { ready = null; throw e }))

  // Insert or update many rows in one statement. `rows` are already clean and carry id and pos.
  async function upsert(sql, rows) {
    if (!rows.length) return
    const json = JSON.stringify(rows.map((r) => ({ ...r, when_text: r.when })))
    await sql`INSERT INTO leads (id, company, person, role, status, source, next, at, when_text, notes, pos)
      SELECT id, company, person, role, status, source, next, at, when_text, notes, pos
      FROM jsonb_to_recordset(${json}::jsonb) AS x(id text, company text, person text, role text, status text, source text, next text, at text, when_text text, notes text, pos integer)
      ON CONFLICT (id) DO UPDATE SET company = EXCLUDED.company, person = EXCLUDED.person, role = EXCLUDED.role,
        status = EXCLUDED.status, source = EXCLUDED.source, next = EXCLUDED.next, at = EXCLUDED.at,
        when_text = EXCLUDED.when_text, notes = EXCLUDED.notes, pos = EXCLUDED.pos, updated_at = now()`
  }

  const nextPos = async (sql) => Number((await sql`SELECT COALESCE(MAX(pos), 0) AS m FROM leads`)[0].m) + 1

  return async function handler(req, res) {
    const send = (code, body) => { res.statusCode = code; res.setHeader('Content-Type', 'application/json'); res.setHeader('Cache-Control', 'no-store'); res.end(JSON.stringify(body)) }
    try {
      if (!hasDatabase()) return send(501, { error: 'No database is connected. The app runs in demo mode.' })
      if (!configured()) return send(503, { error: passwordProblem() + ' Set it in your host\'s environment variables before using the database.' })
      if (!isAuthed(req)) return send(401, { error: 'Not signed in.' })

      const method = req.method
      const body = req.body && typeof req.body === 'object' ? req.body : null
      if (['POST', 'PATCH'].includes(method) && !/^application\/json/i.test(req.headers['content-type'] || '')) {
        return send(415, { error: 'Send JSON with Content-Type: application/json.' })
      }
      const query = req.query || Object.fromEntries(new URL(req.url, 'http://x').searchParams)
      const id = query.id ? String(query.id) : ''
      if (id && !ID.test(id)) return send(400, { error: 'Bad id.' })

      await ensure()
      const sql = getSql()

      if (method === 'GET') {
        const rows = await sql`SELECT * FROM leads ORDER BY pos, created_at, id`
        return send(200, { leads: rows.map(toClient) })
      }

      if (method === 'POST') {
        const list = Array.isArray(body) ? body : Array.isArray(body?.leads) ? body.leads : body ? [body] : []
        if (!list.length) return send(400, { error: 'Send a lead, a list of leads, or { "leads": [...] }.' })
        if (list.length > 500) return send(413, { error: 'At most 500 leads per request.' })
        let pos = await nextPos(sql)
        const rows = [], skipped = []
        list.forEach((raw, i) => {
          const c = clean(raw || {})
          if (!c) { skipped.push(i); return }
          rows.push({ id: newId(), ...c, pos: pos++ })
        })
        await upsert(sql, rows)
        return send(201, { created: rows.map(toClient), skipped })
      }

      if (method === 'PATCH' && id) {
        const found = await sql`SELECT * FROM leads WHERE id = ${id}`
        if (!found.length) return send(404, { error: 'No lead with that id.' })
        const merged = clean(body || {}, toClient(found[0]))
        if (!merged) return send(400, { error: 'A lead needs a company or a person.' })
        await upsert(sql, [{ id, ...merged, pos: found[0].pos }])
        return send(200, { lead: { id, ...merged, pos: found[0].pos } })
      }

      if (method === 'PATCH') { // the web app's sync: { upsert: [...full leads], remove: [ids] }
        const up = Array.isArray(body?.upsert) ? body.upsert : []
        const rm = Array.isArray(body?.remove) ? body.remove.filter((x) => typeof x === 'string' && ID.test(x)) : []
        if (up.length > 1000 || rm.length > 1000) return send(413, { error: 'Too many changes in one request.' })
        const rows = []
        for (const raw of up) {
          if (!raw || typeof raw.id !== 'string' || !ID.test(raw.id)) continue
          const c = clean(raw)
          if (c) rows.push({ id: raw.id, ...c, pos: pos32(raw.pos) })
        }
        await upsert(sql, rows)
        if (rm.length) await sql`DELETE FROM leads WHERE id = ANY(${rm})`
        return send(200, { upserted: rows.length, removed: rm.length })
      }

      if (method === 'DELETE' && id) {
        await sql`DELETE FROM leads WHERE id = ${id}`
        return send(200, { removed: 1 })
      }

      res.setHeader('Allow', 'GET, POST, PATCH, DELETE')
      return send(405, { error: 'Method not allowed.' })
    } catch (e) {
      console.error(e)
      return send(500, { error: 'Something went wrong on the server.' })
    }
  }
}
