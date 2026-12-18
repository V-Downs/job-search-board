// One password, two ways in: a signed cookie for the browser, a bearer token for agents.
import { createHmac, createHash, timingSafeEqual } from 'node:crypto'

const COOKIE = 'jsb_session'
const DAYS = 30

export const MIN_PASSWORD = 10
const PLACEHOLDERS = ['replace-me-with-a-long-password', 'changeme', 'change-me', 'password', 'your-password']

// A password counts as set only when it is long enough and is not one of the sample values in the deploy templates.
export function passwordProblem() {
  const pw = process.env.APP_PASSWORD || ''
  if (!pw) return 'APP_PASSWORD is not set.'
  if (pw.length < MIN_PASSWORD) return `APP_PASSWORD is too short. Use at least ${MIN_PASSWORD} characters.`
  if (PLACEHOLDERS.includes(pw.toLowerCase())) return 'APP_PASSWORD is still the sample value. Set your own long password.'
  return ''
}
export const configured = () => passwordProblem() === ''

const secret = () => process.env.SESSION_SECRET || process.env.APP_PASSWORD || ''
const sign = (value) => createHmac('sha256', secret()).update(value).digest('base64url')
const digest = (s) => createHash('sha256').update(String(s)).digest()
const same = (a, b) => timingSafeEqual(digest(a), digest(b))

export const passwordMatches = (candidate) => configured() && same(candidate || '', process.env.APP_PASSWORD)

function readCookie(req, name) {
  for (const part of (req.headers.cookie || '').split(';')) {
    const i = part.indexOf('=')
    if (i > 0 && part.slice(0, i).trim() === name) {
      try { return decodeURIComponent(part.slice(i + 1).trim()) } catch { return '' } // a bad %-escape is just a bad cookie
    }
  }
  return ''
}

export function isAuthed(req) {
  if (!configured()) return false
  const bearer = /^Bearer (.+)$/i.exec(req.headers.authorization || '')
  if (bearer) { // a bearer guess counts toward the same lockout as a wrong sign-in
    if (lockedOut(req)) return false
    if (same(bearer[1], process.env.APP_PASSWORD)) return true
    recordMiss(req)
    return false
  }
  const token = readCookie(req, COOKIE)
  const [expires, mac] = token.split('.')
  if (!expires || !mac || !(Number(expires) > Date.now())) return false
  return same(mac, sign(expires))
}

const secure = (req) => (req.headers['x-forwarded-proto'] || '').split(',')[0].trim() === 'https'

export function sessionCookie(req) {
  const expires = String(Date.now() + DAYS * 864e5)
  return `${COOKIE}=${encodeURIComponent(expires + '.' + sign(expires))}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${DAYS * 86400}${secure(req) ? '; Secure' : ''}`
}

export const clearCookie = (req) => `${COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0${secure(req) ? '; Secure' : ''}`

// Failed sign-ins per client, kept in memory: 8 misses in 15 minutes pauses that client. This is best effort (each serverless
// instance counts on its own), on top of the 500 ms delay and a long password. Behind a proxy the client is the last hop it added.
const WINDOW = 15 * 60 * 1000, LIMIT = 8
const misses = new Map()
const client = (req) => ((req.headers['x-forwarded-for'] || '').split(',').pop() || '').trim() || req.socket?.remoteAddress || 'unknown'
const recent = (key) => (misses.get(key) || []).filter((t) => Date.now() - t < WINDOW)

export function lockedOut(req) {
  const list = recent(client(req))
  return list.length >= LIMIT ? Math.ceil((WINDOW - (Date.now() - list[0])) / 1000) : 0 // seconds to wait, or 0
}
export function recordMiss(req) {
  const key = client(req)
  misses.set(key, [...recent(key), Date.now()])
  if (misses.size > 5000) for (const [k] of misses) if (!recent(k).length) misses.delete(k)
}
export const clearMisses = (req) => misses.delete(client(req))
