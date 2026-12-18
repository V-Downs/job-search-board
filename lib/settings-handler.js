// The /api/settings endpoint: board-wide settings that should follow you across devices. Today that is the title.
import { isAuthed, configured, passwordProblem } from './auth.js'

export const TITLE_MAX = 60
export const cleanTitle = (v) => (typeof v === 'string' ? v : '').replace(/\u0000/g, '').replace(/\s+/g, ' ').trim().slice(0, TITLE_MAX)

export function makeSettingsHandler({ getSql, hasDatabase }) {
  let ready = null
  const ensure = () => (ready ||= getSql()`CREATE TABLE IF NOT EXISTS settings (
    key text PRIMARY KEY, value text NOT NULL, updated_at timestamptz NOT NULL DEFAULT now())`.catch((e) => { ready = null; throw e }))

  return async function handler(req, res) {
    const send = (code, body) => { res.statusCode = code; res.setHeader('Content-Type', 'application/json'); res.setHeader('Cache-Control', 'no-store'); res.end(JSON.stringify(body)) }
    try {
      if (!hasDatabase()) return send(501, { error: 'No database is connected. The app runs in demo mode.' })
      if (!configured()) return send(503, { error: passwordProblem() + ' Set it in your host\'s environment variables before using the database.' })
      if (!isAuthed(req)) return send(401, { error: 'Not signed in.' })
      await ensure()
      const sql = getSql()

      if (req.method === 'GET') {
        const rows = await sql`SELECT value FROM settings WHERE key = 'title'`
        return send(200, { title: rows.length ? rows[0].value : null })
      }

      if (req.method === 'PATCH') {
        if (!/^application\/json/i.test(req.headers['content-type'] || '')) return send(415, { error: 'Send JSON with Content-Type: application/json.' })
        const body = req.body && typeof req.body === 'object' ? req.body : null
        if (!body || typeof body.title !== 'string') return send(400, { error: 'Send { "title": "..." }. An empty title restores the default.' })
        const title = cleanTitle(body.title)
        if (!title) await sql`DELETE FROM settings WHERE key = 'title'`
        else await sql`INSERT INTO settings (key, value) VALUES ('title', ${title}) ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = now()`
        return send(200, { title: title || null })
      }

      res.setHeader('Allow', 'GET, PATCH')
      return send(405, { error: 'Method not allowed.' })
    } catch (e) {
      console.error(e)
      return send(500, { error: 'Something went wrong on the server.' })
    }
  }
}
