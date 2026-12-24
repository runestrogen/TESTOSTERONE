import { createHash } from 'node:crypto'
import { existsSync } from 'node:fs'
import { resolve } from 'node:path'
import { loadEnv } from 'vite'

const EXPECTED_BRANCH = 'website/security-community'
const EXPECTED_URL_SHA256 =
  '0678082d581e0e5e45ae8326335e1aed880b35eb45bb55b04b61ddcc2624c581'
const EXPECTED_KEY_SHA256 =
  'd1071101cdcce077160409fa31dd4b15837b16c588f1324526e7541b2f2573b0'
const MODE = 'production'
const ENV_FILES = ['.env', '.env.local', '.env.production', '.env.production.local']

function sha256(value) {
  return createHash('sha256').update(value, 'utf8').digest('hex')
}

function stop(message) {
  console.error(`fingerprint-vite-env: ${message}`)
  process.exit(1)
}

function sourceOf(name, resolved) {
  if (Object.prototype.hasOwnProperty.call(process.env, name)) return 'process.env'
  if (resolved) return 'env-file'
  return 'missing'
}

const cwd = process.cwd()
if (!existsSync(resolve(cwd, 'vite.intermediate.config.ts'))) {
  stop('refusing to run outside the website root')
}

const branch = process.env.WORKERS_CI_BRANCH ?? ''
const workersCi = process.env.WORKERS_CI ?? ''
console.log(`fingerprint-vite-env: workers_ci=${workersCi === '1' ? '1' : 'unset-or-other'}`)
console.log(`fingerprint-vite-env: workers_ci_branch=${branch || 'missing'}`)

if (workersCi !== '1') {
  stop('WORKERS_CI is not 1; diagnostic is limited to Workers Builds')
}
if (branch !== EXPECTED_BRANCH) {
  stop('WORKERS_CI_BRANCH is not website/security-community')
}

for (const file of ENV_FILES) {
  console.log(`fingerprint-vite-env: env_file ${file} present=${existsSync(resolve(cwd, file))}`)
}

const resolved = loadEnv(MODE, cwd, 'VITE_')
const url = resolved.VITE_SUPABASE_URL ?? ''
const key = resolved.VITE_SUPABASE_PUBLISHABLE_KEY ?? ''
const urlTrimmed = url.trim()
const keyTrimmed = key.trim()

const urlHash = url ? sha256(url) : ''
const keyHash = key ? sha256(key) : ''
const urlTrimmedHash = urlTrimmed ? sha256(urlTrimmed) : ''
const keyTrimmedHash = keyTrimmed ? sha256(keyTrimmed) : ''

console.log(`fingerprint-vite-env: VITE_SUPABASE_URL present=${Boolean(url)} source=${sourceOf('VITE_SUPABASE_URL', url)} sha256=${urlHash || 'missing'} trimmed_sha256=${urlTrimmedHash || 'missing'} matches_approved=${urlHash === EXPECTED_URL_SHA256}`)
console.log(`fingerprint-vite-env: VITE_SUPABASE_PUBLISHABLE_KEY present=${Boolean(key)} source=${sourceOf('VITE_SUPABASE_PUBLISHABLE_KEY', key)} sha256=${keyHash || 'missing'} trimmed_sha256=${keyTrimmedHash || 'missing'} matches_approved=${keyHash === EXPECTED_KEY_SHA256}`)

if (!url || !key) {
  stop('Vite-resolved Supabase URL or publishable key is missing')
}
if (urlHash !== urlTrimmedHash || keyHash !== keyTrimmedHash) {
  stop('Vite-resolved value changes after trim; refusing to continue')
}
if (urlHash !== EXPECTED_URL_SHA256) {
  stop('Vite-resolved Supabase URL fingerprint does not match the approved rehearsal fingerprint')
}
if (keyHash !== EXPECTED_KEY_SHA256) {
  stop('Vite-resolved publishable key fingerprint does not match the approved rehearsal fingerprint')
}

console.log('fingerprint-vite-env: approved Vite inputs confirmed')
