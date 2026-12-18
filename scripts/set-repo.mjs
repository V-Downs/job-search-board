// Fill in your own details before you publish: node scripts/set-repo.mjs https://github.com/you/job-search-board "Your Name"
// Replaces the placeholder repo URL in the README, the DigitalOcean template and site/config.json, sets the licence holder,
// and rebuilds the landing page. Run it once.
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { execFileSync } from 'node:child_process'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const [repo, name] = process.argv.slice(2).map((s) => (s || '').trim())
const m = /^https:\/\/github\.com\/([\w.-]+)\/([\w.-]+?)(\.git)?\/?$/i.exec(repo || '')
if (!m || !name || /[\r\n]/.test(name)) {
  console.error('Usage: node scripts/set-repo.mjs https://github.com/you/job-search-board "Your Name"')
  process.exit(1)
}
const [, owner, repoName] = m
const clean = `https://github.com/${owner}/${repoName}`

const edit = (file, fn) => { const p = path.join(root, file); fs.writeFileSync(p, fn(fs.readFileSync(p, 'utf8'))) }
const swap = (s) => s.replaceAll('github.com/YOUR-USER/job-search-board', `github.com/${owner}/${repoName}`).replaceAll('github.com%2FYOUR-USER%2Fjob-search-board', `github.com%2F${owner}%2F${repoName}`)

// Sentences that only make sense while the placeholder is there.
const STALE = ['Replace `YOUR-USER` with wherever you host this repo. ', 'Before you use the button, replace `YOUR-USER` in that file and in the link above with your GitHub username. ', '# Replace YOUR-USER with your GitHub username (or run `npm run build:site`, which does not touch this file).\n']
const unstale = (s) => STALE.reduce((t, x) => t.replace(x, ''), s)
for (const f of ['README.md', '.do/deploy.template.yaml', 'prompts/setup-digitalocean.md']) edit(f, (s) => unstale(swap(s)))
edit('site/config.json', (s) => JSON.stringify({ ...JSON.parse(s), repo: clean }, null, 2) + '\n')
edit('LICENSE', (s) => s.replace('YOUR NAME', name))
execFileSync(process.execPath, [path.join(root, 'scripts/build-site.mjs')], { stdio: 'inherit' })
console.log(`Done. Repo set to ${clean}. Check README.md, then commit.`)
