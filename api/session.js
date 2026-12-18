// GET: which mode is the app in? POST: sign in with the password. DELETE: sign out.
import { configured, isAuthed, passwordMatches, sessionCookie, clearCookie, passwordProblem, lockedOut, recordMiss, clearMisses } from '../lib/auth.js'
import { hasDatabase } from '../lib/db.js'

const wait = (ms) => new Promise((r) => setTimeout(r, ms))

export default async function handler(req, res) {
  try { return await route(req, res) } catch (e) {
    console.error(e)
    if (!res.headersSent) { res.statusCode = 500; res.setHeader('Content-Type', 'application/json'); res.end(JSON.stringify({ error: 'Something went wrong on the server.' })) }
  }
}

async function route(req, res) {
  const send = (code, body) => { res.statusCode = code; res.setHeader('Content-Type', 'application/json'); res.setHeader('Cache-Control', 'no-store'); res.end(JSON.stringify(body)) }

  if (req.method === 'GET') {
    if (!hasDatabase()) return send(200, { mode: 'demo' })
    if (!configured()) return send(200, { mode: 'needs-password', reason: passwordProblem() })
    return send(200, { mode: 'server', authed: isAuthed(req) })
  }

  if (req.method === 'POST') {
    if (!hasDatabase() || !configured()) return send(400, { error: 'Sign-in is not set up.' })
    const wait_s = lockedOut(req)
    if (wait_s) { res.setHeader('Retry-After', String(wait_s)); return send(429, { error: 'Too many wrong passwords. Try again in a few minutes.' }) }
    if (!/^application\/json/i.test(req.headers['content-type'] || '')) return send(415, { error: 'Send JSON.' })
    const password = req.body && typeof req.body.password === 'string' ? req.body.password : ''
    if (!passwordMatches(password)) { recordMiss(req); await wait(500); return send(401, { error: 'Wrong password.' }) }
    clearMisses(req)
    res.setHeader('Set-Cookie', sessionCookie(req))
    return send(200, { ok: true })
  }

  if (req.method === 'DELETE') {
    res.setHeader('Set-Cookie', clearCookie(req))
    return send(200, { ok: true })
  }

  res.setHeader('Allow', 'GET, POST, DELETE')
  return send(405, { error: 'Method not allowed.' })
}
