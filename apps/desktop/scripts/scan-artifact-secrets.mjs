#!/usr/bin/env node
/**
 * Scan built desktop artifacts (dist/, release/, an unpacked installer) for credentials and
 * build-machine data before anything ships. Reports file + finding type + count only; a matched
 * value is never printed. Exit 1 when a credential is found.
 *
 *   node scripts/scan-artifact-secrets.mjs dist release/win-unpacked
 *
 * `.asar` archives are read entry by entry.
 *
 * Public client identifiers (Firebase web key, OAuth desktop client ID) are allowed only inside
 * the committed aro-cloud.config.json values; anything else matching a credential shape fails.
 */
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'

import { isMain } from './utils.mjs'

export const CREDENTIAL_PATTERNS = {
  private_key: /-----BEGIN (?:[A-Z]+ )?PRIVATE KEY-----/g,
  service_account: /"type"\s*:\s*"service_account"/g,
  google_oauth_client_secret: /GOCSPX-[0-9A-Za-z_-]{20,}/g,
  openai_key: /\bsk-(?:proj-)?[A-Za-z0-9_-]{32,}/g,
  anthropic_key: /\bsk-ant-[A-Za-z0-9_-]{20,}/g,
  github_token: /\bgh[pousr]_[A-Za-z0-9]{36}\b/g,
  aws_access_key: /\bAKIA[0-9A-Z]{16}\b/g,
  slack_token: /\bxox[baprs]-[0-9A-Za-z-]{10,}/g,
  google_api_key: /\bAIza[0-9A-Za-z_-]{35}\b/g,
  jwt: /\beyJ[A-Za-z0-9_-]{10,}\.eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}/g
}

// Not credentials, but must not ship: the build machine's user home leaks a username.
export const PRIVACY_PATTERNS = {
  build_machine_user_path: /[A-Za-z]:[\\/]{1,2}Users[\\/]{1,2}(?!Public\b|Default\b|runneradmin\b)[A-Za-z0-9._-]+[\\/]/g,
  posix_user_home: /\/(?:home|Users)\/(?!runner\b|user\b|ubuntu\b)[a-z0-9._-]+\/(?:Projects|src|dev|Desktop|Documents)\//g
}

const TEXT_EXT = /\.(?:m?js|cjs|json|map|html|css|txt|md|ya?ml|ini|cfg|toml|py|ps1|sh|env|xml|plist)$/i

/** Findings in one text: [{ type, kind: 'credential'|'privacy', count }]. Values are never returned. */
export function findSecrets(text, { allowed = [] } = {}) {
  const findings = []
  for (const [kind, table] of [['credential', CREDENTIAL_PATTERNS], ['privacy', PRIVACY_PATTERNS]]) {
    for (const [type, re] of Object.entries(table)) {
      const count = (text.match(re) || []).filter(value => !allowed.includes(value)).length
      if (count) findings.push({ type, kind, count })
    }
  }
  return findings
}

function* walk(path) {
  const st = statSync(path)
  if (st.isFile()) {
    yield path
    return
  }
  for (const entry of readdirSync(path, { withFileTypes: true })) {
    if (entry.name === 'node_modules') continue
    yield* walk(join(path, entry.name))
  }
}

// A packaged app's main bundle lives inside resources/app.asar: read its entries rather than
// skipping it as binary. @electron/asar ships with electron-builder; if it can't load, the scan
// fails instead of reporting an archive it never read as clean.
async function asarEntries(archive) {
  const asar = await import('@electron/asar')
  return asar.listPackage(archive, { isPack: false })
    .map(entry => entry.replace(/^[\\/]+/, ''))
    .filter(entry => TEXT_EXT.test(entry))
    .map(entry => {
      try {
        return { name: entry, text: asar.extractFile(archive, entry).toString('utf8') }
      } catch {
        return null // a directory or an entry stored in app.asar.unpacked (scanned on disk)
      }
    })
    .filter(Boolean)
}

export async function scanPaths(paths, { allowed = [] } = {}) {
  const results = []
  const record = (file, text) => {
    const findings = findSecrets(text, { allowed })
    if (findings.length) results.push({ file, findings })
  }
  for (const root of paths) {
    for (const file of walk(root)) {
      if (file.endsWith('.asar')) {
        for (const { name, text } of await asarEntries(file)) record(`${relative(process.cwd(), file)}!${name}`, text)
        continue
      }
      if (!TEXT_EXT.test(file) || statSync(file).size > 64 * 1024 * 1024) continue
      record(relative(process.cwd(), file), readFileSync(file, 'utf8'))
    }
  }
  return results
}

function publicConfigValues() {
  const config = JSON.parse(readFileSync(new URL('../aro-cloud.config.json', import.meta.url), 'utf8'))
  return [config.apiKey, config.googleClientId].filter(Boolean)
}

if (isMain(import.meta.url)) {
  const paths = process.argv.slice(2)
  if (!paths.length) {
    console.error('usage: scan-artifact-secrets.mjs <dir|file>...')
    process.exit(2)
  }
  const results = await scanPaths(paths, { allowed: publicConfigValues() })
  let credentials = 0
  for (const { file, findings } of results) {
    for (const f of findings) {
      if (f.kind === 'credential') credentials += f.count
      console.log(`${f.kind}\t${f.type}\t${f.count}\t${file}`)
    }
  }
  console.log(`scanned ${paths.join(', ')}: ${credentials} credential match(es), ` +
    `${results.reduce((n, r) => n + r.findings.filter(f => f.kind === 'privacy').length, 0)} privacy finding(s)`)
  process.exit(credentials ? 1 : 0)
}
