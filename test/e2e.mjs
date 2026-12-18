// End-to-end and security tests. Starts a Postgres wire-protocol server (PGlite) and the real bin/start.js against it,
// then drives it over HTTP. Run with: npm test (takes a couple of minutes). Ports 4181-4186 and 5433 must be free.
import { PGlite } from '@electric-sql/pglite'
import { PGLiteSocketServer } from '@electric-sql/pglite-socket'
import { spawn } from 'node:child_process'
import assert from 'node:assert/strict'

import path from 'node:path'
import { fileURLToPath } from 'node:url'
const R = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const db = await PGlite.create()
const pgServer = new PGLiteSocketServer({ db, port: 5433, host: '127.0.0.1' })
await pgServer.start()

const run = (env) => new Promise((resolve, reject) => {
  const p = spawn(process.execPath, [R + '/bin/start.js'], { env: { ...process.env, PORT: env.PORT, DATABASE_URL: env.DATABASE_URL ?? '', APP_PASSWORD: env.APP_PASSWORD ?? '', PG_POOL_MAX: '1' }, cwd: R })
  let out = ''; p.stdout.on('data', (d) => { out += d; if (out.includes('on port')) resolve(p) }); p.stderr.on('data', (d) => process.stderr.write(d))
  p.on('error', reject)
})
const hit = async (port, path, { method = 'GET', body, headers = {} } = {}) => {
  const r = await fetch('http://127.0.0.1:' + port + path, { method, headers: { ...(body ? { 'content-type': 'application/json' } : {}), ...headers }, body: body ? JSON.stringify(body) : undefined, redirect: 'manual' })
  const t = await r.text(); let j = null; try { j = JSON.parse(t) } catch {}
  return { code: r.status, json: j, text: t, headers: r.headers }
}

// --- database mode
const A = await run({ PORT: '4181', DATABASE_URL: 'postgres://postgres:x@127.0.0.1:5433/postgres?sslmode=disable', APP_PASSWORD: 'hunter2-long-enough' })
try {
  assert.equal((await hit(4181, '/healthz')).json.ok, true)
  const page = await hit(4181, '/'); assert.equal(page.code, 200); assert.match(page.text, /Job Search 2027/)
  assert.equal(page.headers.get('x-frame-options'), 'DENY')
  // nothing outside index.html and logos/ is served
  for (const p of ['/package.json', '/.env.example', '/lib/db.js', '/bin/start.js', '/node_modules/pg/package.json', '/logos/../package.json', '/%2e%2e/package.json', '/logos/%2e%2e/package.json'])
    assert.equal((await hit(4181, p)).code, 404, 'must not serve ' + p)
  assert.deepEqual((await hit(4181, '/api/session')).json, { mode: 'server', authed: false })
  assert.equal((await hit(4181, '/api/leads')).code, 401)
  const bad = await hit(4181, '/api/session', { method: 'POST', body: { password: 'nope' } }); assert.equal(bad.code, 401)
  const ok = await hit(4181, '/api/session', { method: 'POST', body: { password: 'hunter2-long-enough' } }); assert.equal(ok.code, 200)
  const cookie = ok.headers.get('set-cookie').split(';')[0]
  const bearer = { authorization: 'Bearer hunter2-long-enough' }
  const made = await hit(4181, '/api/leads', { method: 'POST', headers: bearer, body: { leads: [{ company: 'Acme', person: 'Jo', status: 'scheduled', at: '2027-01-05T10:30' }, { company: 'Beta' }] } })
  assert.equal(made.code, 201); assert.equal(made.json.created.length, 2)
  const list = await hit(4181, '/api/leads', { headers: { cookie } }); assert.deepEqual(list.json.leads.map((l) => l.company), ['Acme', 'Beta'])
  const id = made.json.created[0].id
  assert.equal((await hit(4181, '/api/leads?id=' + id, { method: 'PATCH', headers: bearer, body: { status: 'interviewing' } })).json.lead.status, 'interviewing')
  assert.equal((await hit(4181, '/api/leads', { method: 'PATCH', headers: bearer, body: { upsert: [{ id: 'n1', company: 'Gamma', pos: 9 }], remove: [made.json.created[1].id] } })).json.upserted, 1)
  assert.deepEqual((await hit(4181, '/api/leads', { headers: bearer })).json.leads.map((l) => l.company), ['Acme', 'Gamma'])
  assert.equal((await hit(4181, '/api/leads?id=' + id, { method: 'DELETE', headers: bearer })).code, 200)
  const inj = await hit(4181, '/api/leads', { method: 'POST', headers: bearer, body: { company: "x'); DROP TABLE leads;--" } }); assert.equal(inj.code, 201)
  assert.equal((await hit(4181, '/api/leads', { headers: bearer })).json.leads.length, 2)
  // bad JSON and wrong content type
  const r1 = await fetch('http://127.0.0.1:4181/api/leads', { method: 'POST', headers: { ...bearer, 'content-type': 'application/json' }, body: '{nope' }); assert.equal(r1.status, 400)
  assert.equal((await fetch('http://127.0.0.1:4181/api/leads', { method: 'POST', headers: { ...bearer, 'content-type': 'text/plain' }, body: 'x' })).status, 415)
  // settings: the title
  assert.equal((await hit(4181, '/api/settings')).code, 401)
  assert.deepEqual((await hit(4181, '/api/settings', { headers: bearer })).json, { title: null })
  assert.deepEqual((await hit(4181, '/api/settings', { method: 'PATCH', headers: bearer, body: { title: '  My   Search ' } })).json, { title: 'My Search' })
  assert.deepEqual((await hit(4181, '/api/settings', { headers: { cookie } })).json, { title: 'My Search' })
  assert.equal((await hit(4181, '/api/settings', { method: 'PATCH', headers: bearer, body: { title: 'x'.repeat(100) } })).json.title.length, 60)
  assert.equal((await hit(4181, '/api/settings', { method: 'PATCH', headers: bearer, body: { title: "x'); DROP TABLE settings;--" } })).code, 200)
  assert.equal((await hit(4181, '/api/settings', { headers: bearer })).json.title, "x'); DROP TABLE settings;--")
  assert.equal((await hit(4181, '/api/settings', { method: 'PATCH', headers: bearer, body: { nope: 1 } })).code, 400)
  assert.equal((await fetch('http://127.0.0.1:4181/api/settings', { method: 'PATCH', headers: { ...bearer, 'content-type': 'text/plain' }, body: 'x' })).status, 415)
  assert.deepEqual((await hit(4181, '/api/settings', { method: 'PATCH', headers: bearer, body: { title: '   ' } })).json, { title: null }, 'empty restores the default')
  assert.deepEqual((await hit(4181, '/api/settings', { headers: bearer })).json, { title: null })
  assert.equal((await hit(4181, '/api/settings', { method: 'DELETE', headers: bearer })).code, 405)
  // a malformed cookie must be a plain "not signed in", never a crash
  for (const c of ['jsb_session=%E0%A4%A', 'jsb_session=%', 'jsb_session=a.b.c', 'x=%zz; jsb_session=%ff']) {
    const r1 = await hit(4181, '/api/session', { headers: { cookie: c } }); assert.equal(r1.code, 200); assert.equal(r1.json.authed, false)
    assert.equal((await hit(4181, '/api/leads', { headers: { cookie: c } })).code, 401)
    assert.equal((await hit(4181, '/api/settings', { headers: { cookie: c } })).code, 401)
  }
  assert.equal((await hit(4181, '/healthz')).json.ok, true, 'server is still up')
  // headers: CSP on the page, sandbox on files
  const pg1 = await hit(4181, '/'); assert.match(pg1.headers.get('content-security-policy'), /frame-ancestors 'none'/)
  assert.match(pg1.headers.get('content-security-policy'), /object-src 'none'/)
  assert.equal((await hit(4181, '/logos/%E0%A4%A')).code, 404, 'bad percent-encoding is a 404, not a 500')
  // NUL bytes and huge positions are cleaned, not a 500
  const nul = await hit(4181, '/api/leads', { method: 'POST', headers: bearer, body: { company: 'Nul\u0000Co', notes: 'a\u0000b' } })
  assert.equal(nul.code, 201); assert.equal(nul.json.created[0].company, 'NulCo'); assert.equal(nul.json.created[0].notes, 'ab')
  const big = await hit(4181, '/api/leads', { method: 'PATCH', headers: bearer, body: { upsert: [{ id: 'bigpos', company: 'Big', pos: 1e15 }] } })
  assert.equal(big.code, 200)
  assert.equal((await hit(4181, '/api/settings', { method: 'PATCH', headers: bearer, body: { title: 'T\u0000itle' } })).json.title, 'Title')
  // sign-in: the right password works, then repeated wrong ones are paused
  assert.equal((await hit(4181, '/api/session', { method: 'POST', body: { password: 'hunter2-long-enough' } })).code, 200)
  for (let i = 0; i < 8; i++) assert.equal((await hit(4181, '/api/session', { method: 'POST', body: { password: 'nope' + i } })).code, 401)
  const locked = await hit(4181, '/api/session', { method: 'POST', body: { password: 'nope9' } })
  assert.equal(locked.code, 429); assert.ok(Number(locked.headers.get('retry-after')) > 0)
  assert.equal((await hit(4181, '/api/session', { method: 'POST', body: { password: 'hunter2-long-enough' } })).code, 429, 'even the right password waits')
  console.log('database mode over pg: ok')
} finally { A.kill('SIGTERM') }

// --- weak or sample passwords count as not set
for (const [port, pw, re] of [[4184, 'short', /too short/], [4185, 'replace-me-with-a-long-password', /sample value/]]) {
  const W = await run({ PORT: String(port), DATABASE_URL: 'postgres://postgres:x@127.0.0.1:5433/postgres?sslmode=disable', APP_PASSWORD: pw })
  try {
    const r = (await hit(port, '/api/session')).json
    assert.equal(r.mode, 'needs-password'); assert.match(r.reason, re)
    assert.equal((await hit(port, '/api/leads', { headers: { authorization: 'Bearer ' + pw } })).code, 503, 'a weak password cannot be used even as a bearer token')
    assert.equal((await hit(port, '/api/session', { method: 'POST', body: { password: pw } })).code, 400)
  } finally { W.kill('SIGTERM') }
}
console.log('weak passwords refused: ok')

// --- database set but no password: must refuse
const B = await run({ PORT: '4182', DATABASE_URL: 'postgres://postgres:x@127.0.0.1:5433/postgres?sslmode=disable' })
try {
  assert.deepEqual((await hit(4182, '/api/session')).json, { mode: 'needs-password', reason: 'APP_PASSWORD is not set.' })
  assert.equal((await hit(4182, '/api/leads', { headers: { authorization: 'Bearer ' } })).code, 503)
  assert.equal((await hit(4182, '/api/settings')).code, 503)
  console.log('no password => locked: ok')
} finally { B.kill('SIGTERM') }

// --- no database: demo mode
const C = await run({ PORT: '4183' })
try {
  assert.deepEqual((await hit(4183, '/api/session')).json, { mode: 'demo' })
  assert.equal((await hit(4183, '/api/leads')).code, 501)
  assert.equal((await hit(4183, '/api/settings')).code, 501)
  assert.equal((await hit(4183, '/')).code, 200)
  console.log('demo mode: ok')
} finally { C.kill('SIGTERM') }

// --- wrong bearer tokens are throttled like wrong sign-ins, per client
const D = await run({ PORT: '4186', DATABASE_URL: 'postgres://postgres:x@127.0.0.1:5433/postgres?sslmode=disable', APP_PASSWORD: 'hunter2-long-enough' })
try {
  const good = { authorization: 'Bearer hunter2-long-enough', 'x-forwarded-for': '9.9.9.9' }
  assert.equal((await hit(4186, '/api/leads', { headers: good })).code, 200)
  for (let i = 0; i < 8; i++) assert.equal((await hit(4186, '/api/leads', { headers: { authorization: 'Bearer wrong' + i, 'x-forwarded-for': '8.8.8.8' } })).code, 401)
  assert.equal((await hit(4186, '/api/leads', { headers: { ...good, 'x-forwarded-for': '8.8.8.8' } })).code, 401, 'a guesser stays locked out, even with the right token')
  assert.equal((await hit(4186, '/api/leads', { headers: good })).code, 200, 'other clients are not affected')
  console.log('bearer guessing throttled: ok')
} finally { D.kill('SIGTERM') }

await pgServer.stop(); await db.close()
console.log('ALL OK'); process.exit(0)
