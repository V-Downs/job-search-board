// A small Node server for hosts that run a process (Render, DigitalOcean, your own machine).
// On Vercel you do not need it: Vercel serves index.html and runs api/*.js itself.
import http from 'node:http'
import fs from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import leads from '../api/leads.js'
import session from '../api/session.js'
import settings from '../api/settings.js'
import { closePool } from '../lib/db.js'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const PORT = Number(process.env.PORT) || 3000
const MAX_BODY = 4 * 1024 * 1024
const TYPES = { '.html': 'text/html; charset=utf-8', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.ico': 'image/x-icon' }
const HEADERS = { 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'same-origin', 'X-Frame-Options': 'DENY', 'Permissions-Policy': 'camera=(), microphone=(), geolocation=()' }
// The page is one file with inline script and style, so those are allowed; everything else is limited to this site (plus Google Fonts).
const PAGE_CSP = "default-src 'none'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; img-src 'self' data:; connect-src 'self'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'; object-src 'none'"
const FILE_CSP = "default-src 'none'; style-src 'unsafe-inline'; sandbox" // images opened directly cannot run script

const json = (res, code, body) => { res.writeHead(code, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...HEADERS }); res.end(JSON.stringify(body)) }

async function readBody(req) {
  const chunks = []; let size = 0
  for await (const c of req) { size += c.length; if (size > MAX_BODY) throw Object.assign(new Error('too large'), { code: 413 }); chunks.push(c) }
  return Buffer.concat(chunks).toString('utf8')
}

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, 'http://localhost')
    for (const [k, v] of Object.entries(HEADERS)) res.setHeader(k, v)

    if (url.pathname === '/healthz') return json(res, 200, { ok: true })

    const routes = { '/api/leads': leads, '/api/session': session, '/api/settings': settings }
    if (routes[url.pathname]) {
      req.query = Object.fromEntries(url.searchParams)
      if (['POST', 'PATCH', 'PUT'].includes(req.method)) {
        const raw = await readBody(req)
        if (raw && /^application\/json/i.test(req.headers['content-type'] || '')) {
          try { req.body = JSON.parse(raw) } catch { return json(res, 400, { error: 'That is not valid JSON.' }) }
        }
      }
      return await routes[url.pathname](req, res) // await, so a failing handler lands in the catch below instead of crashing the process
    }

    // Static files: the page, and an optional logos/ folder. Nothing else in the repo is served.
    if (req.method !== 'GET' && req.method !== 'HEAD') { res.setHeader('Allow', 'GET, HEAD'); return json(res, 405, { error: 'Method not allowed.' }) }
    let rel = null
    if (url.pathname === '/' || url.pathname === '/index.html') rel = 'index.html'
    else if (url.pathname.startsWith('/logos/')) { try { rel = decodeURIComponent(url.pathname.slice(1)) } catch { return json(res, 404, { error: 'Not found.' }) } }
    const file = rel && path.resolve(root, rel)
    const allowed = file && (file === path.join(root, 'index.html') || file.startsWith(path.join(root, 'logos') + path.sep))
    if (!allowed || !TYPES[path.extname(file).toLowerCase()]) return json(res, 404, { error: 'Not found.' })
    const data = await fs.readFile(file).catch(() => null)
    if (!data) return json(res, 404, { error: 'Not found.' })
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(file).toLowerCase()], 'Cache-Control': rel === 'index.html' ? 'no-cache' : 'public, max-age=3600', 'Content-Security-Policy': rel === 'index.html' ? PAGE_CSP : FILE_CSP, ...HEADERS })
    res.end(req.method === 'HEAD' ? undefined : data)
  } catch (e) {
    if (e && e.code === 413) { res.setHeader('Connection', 'close'); return json(res, 413, { error: 'That request is too large.' }) }
    console.error(e)
    if (!res.headersSent) json(res, 500, { error: 'Something went wrong on the server.' })
  }
})

server.listen(PORT, '0.0.0.0', () => {
  console.log(`Job Search Board on port ${PORT} (${process.env.DATABASE_URL ? 'database mode' : 'demo mode'})`)
})

// One bad request must never take the whole server down.
process.on('unhandledRejection', (e) => console.error('Unhandled rejection:', e))
process.on('uncaughtException', (e) => console.error('Uncaught exception:', e))

const stop = () => { server.close(async () => { await closePool(); process.exit(0) }); setTimeout(() => process.exit(0), 8000).unref() }
process.on('SIGTERM', stop); process.on('SIGINT', stop)
