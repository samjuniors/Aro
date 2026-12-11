// Controlled Windows NSIS beta candidate build and verification.
// This script cannot tag, publish, or overwrite GitHub release assets.
import { spawnSync, execFileSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { createHash } from 'node:crypto'
import { fileURLToPath } from 'node:url'
import { createRequire } from 'node:module'

const require = createRequire(import.meta.url)

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
const appDir = path.join(root, 'apps/desktop')

export function betaVersion(tag) {
  const match = /^v(\d+\.\d+\.\d+-beta\.[1-9]\d*)$/.exec(tag)
  if (!match) throw new Error('Expected a version like v1.0.0-beta.2; no stable/canary release here')
  return match[1]
}

export function expectedBetaArtifact(version) {
  return `Aro-${version}-x64-setup.exe`
}

export function inspectBetaArtifacts(directory, tag) {
  const version = betaVersion(tag)
  const errors = []
  const exe = expectedBetaArtifact(version)
  const artifact = path.join(directory, exe)
  const blockmap = path.join(directory, exe + '.blockmap')
  const betaYaml = path.join(directory, 'beta.yml')

  if (!fs.existsSync(artifact)) errors.push(`Missing versioned installer: ${exe}`)
  if (!fs.existsSync(blockmap)) errors.push(`Missing blockmap: ${exe}.blockmap`)
  if (!fs.existsSync(betaYaml)) errors.push('Missing isolated prerelease feed: beta.yml')
  if (fs.existsSync(path.join(directory, 'latest.yml'))) errors.push('Beta release must never contain latest.yml')

  if (fs.existsSync(betaYaml)) {
    const text = fs.readFileSync(betaYaml, 'utf8')
    if (!text.includes(`version: ${version}`)) errors.push(`beta.yml version does not match ${version}`)
    const url = /^\s*-\s*url:\s*(.+)\s*$/m.exec(text)?.[1]?.trim()
    if (url !== exe) errors.push(`beta.yml URL must point to ${exe}`)
    const digest = /^\s*sha512:\s*(.+)\s*$/m.exec(text)?.[1]?.trim()
    if (fs.existsSync(artifact)) {
      const actual = createHash('sha512').update(fs.readFileSync(artifact)).digest('base64')
      if (!digest || digest !== actual) errors.push('Installer SHA-512 does not match beta.yml')
    }
  }
  if (fs.existsSync(artifact)) {
    const size = fs.statSync(artifact).size
    if (size < 1_000_000) errors.push('Installer is unexpectedly small; inspect payload')
  }
  return errors
}

function run(command, args, env) {
  const result = spawnSync(command, args, {
    cwd: root,
    shell: process.platform === 'win32',
    stdio: 'inherit',
    env
  })
  if (result.error) throw result.error
  if (result.status !== 0) throw new Error(`${command} exited ${result.status}`)
}

function requireCleanGit() {
  const changed = execFileSync('git', ['status', '--porcelain', '--untracked-files=no'], { cwd: root, encoding: 'utf8' })
  if (changed.trim()) throw new Error('Beta candidate builds require a clean, committed checkout')
  const sha = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: root, encoding: 'utf8' }).trim()
  console.log('Source commit:', sha)
}

export function inspectPackagedApp(directory, version) {
  const errors = []
  const resources = path.join(directory, 'win-unpacked', 'resources')
  const asar = path.join(resources, 'app.asar')
  const update = path.join(resources, 'app-update.yml')
  if (!fs.existsSync(asar)) {
    errors.push('Missing packaged app.asar: cannot verify embedded application version')
  } else {
    try {
      const metadata = JSON.parse(require('@electron/asar').extractFile(asar, 'package.json').toString('utf8'))
      if (metadata.version !== version) errors.push(`Embedded app version ${metadata.version} does not match ${version}`)
      if (metadata.name !== 'AroBeta') errors.push(`Embedded beta package name is not AroBeta: ${metadata.name}`)
    } catch (error) {
      errors.push(`Unable to inspect packaged application: ${error.message}`)
    }
  }
  if (!fs.existsSync(update)) {
    errors.push('Missing packaged app-update.yml')
  } else {
    const feed = fs.readFileSync(update, 'utf8')
    if (!/^channel:\s*beta\s*$/m.test(feed)) errors.push('Packaged updater channel is not beta')
    if (!/^provider:\s*github\s*$/m.test(feed) || !/^owner:\s*samjuniors\s*$/m.test(feed) || !/^repo:\s*aro-public\s*$/m.test(feed)) {
      errors.push('Packaged updater points away from samjuniors/aro-public')
    }
  }
  return errors
}

function verifyWindowsSignature(artifact) {
  if (process.platform !== 'win32') throw new Error('Windows signer acceptance requires a real Windows host')
  const ps = `$s=Get-AuthenticodeSignature -LiteralPath '${artifact.replaceAll("'", "''")}'; Write-Output $s.Status; if($s.Status -ne 'Valid'){ exit 1 }`
  const result = spawnSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', ps], {
    cwd: root, encoding: 'utf8', windowsHide: true
  })
  if (result.status !== 0) throw new Error('Installer signature is not valid; refusing to certify this beta')
  console.log('Authenticode:', result.stdout.trim())
}

export function main(argv = process.argv.slice(2)) {
  const index = argv.indexOf('--tag')
  const tag = index < 0 ? '' : argv[index + 1]
  const version = betaVersion(tag)
  const dryRun = argv.includes('--dry-run')
  const build = argv.includes('--build')
  const verify = argv.includes('--verify')
  if ([dryRun, build, verify].filter(Boolean).length !== 1) {
    throw new Error('Choose exactly one: --dry-run, --build, or --verify')
  }
  const relOutput = `build/release-beta-${version}`
  const directory = path.join(appDir, relOutput)
  const flags = [
    '--win', 'nsis', '--x64',
    `-c.extraMetadata.version=${version}`,
    `-c.directories.output=${relOutput}`
  ]
  const env = { ...process.env, HERMES_PAYLOAD_TAG: tag, HERMES_PAYLOAD_VERSION: version,
    HERMES_DESKTOP_VARIANT: '', ARO_DESKTOP_VARIANT: '', HERMES_BUILD_COMMIT: '',
    ARO_BETA_NSIS_ONLY: '1',
    ARO_RELEASE_REPOSITORY: 'samjuniors/aro-public' }
  console.log('Aro beta candidate:', tag, 'output:', directory)
  if (dryRun) {
    console.log('Environment: HERMES_PAYLOAD_TAG=' + tag)
    console.log('Build command: npm run build --workspace apps/desktop')
    console.log('Package command: npm run builder --workspace apps/desktop -- ' + flags.join(' '))
    return 0
  }
  if (build) {
    if (process.platform !== 'win32') throw new Error('The beta NSIS installer must be built on Windows')
    requireCleanGit()
    // electron-builder can create an empty target directory before a failed
    // packaging step. Retry only if it is actually empty: never overwrite an
    // existing executable, update feed, or other candidate bytes.
    if (fs.existsSync(directory) && (!fs.statSync(directory).isDirectory() || fs.readdirSync(directory).length)) {
      throw new Error('Output directory contains prior candidate bytes; never overwrite a candidate')
    }
    run('npm.cmd', ['run', 'build', '--workspace', 'apps/desktop'], env)
    run('npm.cmd', ['run', 'builder', '--workspace', 'apps/desktop', '--', ...flags], env)
  }
  const errors = [...inspectBetaArtifacts(directory, tag), ...inspectPackagedApp(directory, version)]
  if (errors.length) throw new Error(errors.join('; '))
  verifyWindowsSignature(path.join(directory, expectedBetaArtifact(version)))
  console.log('PASS: beta version, feed, digest, and Authenticode signature')
  return 0
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    process.exitCode = main()
  } catch (error) {
    console.error('RELEASE BLOCKED:', error.message)
    process.exitCode = 1
  }
}
