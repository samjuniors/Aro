// Controlled Windows NSIS candidate build and verification, for beta tags
// (vX.Y.Z-beta.N, isolated AroBeta identity and beta.yml feed) and stable tags
// (vX.Y.Z, the stable Aro identity and latest.yml feed).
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
const publicRepo = 'samjuniors/OLYQA'
const [publicOwner, publicName] = publicRepo.split('/')

export function betaVersion(tag) {
  const match = /^v(\d+\.\d+\.\d+-beta\.[1-9]\d*)$/.exec(tag)
  if (!match) throw new Error('Expected a version like v1.0.0-beta.2; no stable/canary release here')
  return match[1]
}

// The release track a tag builds. Canary and other prerelease forms stay out:
// they have their own pipelines and must never reach this candidate path.
export function releaseTrack(tag) {
  const beta = /^v(\d+\.\d+\.\d+-beta\.[1-9]\d*)$/.exec(tag || '')
  if (beta) {
    return { track: 'beta', version: beta[1], feed: 'beta.yml', channel: 'beta', packageName: 'AroBeta',
      nsisOnlyEnv: 'ARO_BETA_NSIS_ONLY', forbiddenFeed: /^latest(?:-.*)?\.ya?ml$/i }
  }
  const stable = /^v((?:0|[1-9]\d*)\.(?:0|[1-9]\d*)\.(?:0|[1-9]\d*))$/.exec(tag || '')
  if (stable) {
    return { track: 'stable', version: stable[1], feed: 'latest.yml', channel: 'latest', packageName: 'Aro',
      nsisOnlyEnv: 'ARO_STABLE_NSIS_ONLY', forbiddenFeed: /^(?:beta|canary)(?:-.*)?\.ya?ml$/i }
  }
  throw new Error('Expected a version like v1.0.0 or v1.0.0-beta.2; no canary release here')
}

export function expectedArtifact(version) {
  return `OLYQA-${version}-x64-setup.exe`
}

export const expectedBetaArtifact = expectedArtifact

function readFeed(file, errors, label = path.basename(file)) {
  try {
    // Parse the same YAML format Electron consumes. Substring/regex checks
    // miss duplicate keys, comments and version-prefix matches.
    const feed = require('js-yaml').load(fs.readFileSync(file, 'utf8'))
    if (!feed || typeof feed !== 'object' || Array.isArray(feed)) throw new Error('expected a YAML mapping')
    return feed
  } catch (error) {
    errors.push(`Invalid ${label}: ${error.message}`)
    return null
  }
}

export function inspectArtifacts(directory, tag) {
  const { track, version, feed: feedName, forbiddenFeed } = releaseTrack(tag)
  const errors = []
  const exe = expectedArtifact(version)
  const artifact = path.join(directory, exe)
  const blockmap = path.join(directory, exe + '.blockmap')
  const feedYaml = path.join(directory, feedName)
  const installer = fs.statSync(artifact, { throwIfNoEntry: false })
  const blockmapStat = fs.statSync(blockmap, { throwIfNoEntry: false })

  if (!installer?.isFile()) errors.push(`Missing versioned installer: ${exe}`)
  else if (installer.size < 1_000_000) errors.push('Installer is unexpectedly small; inspect payload')
  if (!blockmapStat?.isFile() || !blockmapStat.size) errors.push(`Missing or empty blockmap: ${exe}.blockmap`)
  for (const file of fs.existsSync(directory) ? fs.readdirSync(directory) : []) {
    if (forbiddenFeed.test(file)) {
      errors.push(`${track === 'beta' ? 'Beta' : 'Stable'} release must never contain ${file}`)
    }
  }
  if (!fs.existsSync(feedYaml)) {
    errors.push(track === 'beta' ? 'Missing isolated prerelease feed: beta.yml' : 'Missing stable feed: latest.yml')
    return errors
  }

  const feed = readFeed(feedYaml, errors)
  if (!feed) return errors
  if (feed.version !== version) errors.push(`${feedName} version does not match ${version}`)
  const file = Array.isArray(feed.files) && feed.files.length === 1 && feed.files[0]
  if (!file || typeof file !== 'object') {
    errors.push(`${feedName} must list exactly one installer`)
  } else {
    if (file.url !== exe) errors.push(`${feedName} URL must point to ${exe}`)
    if (installer?.isFile()) {
      const actual = createHash('sha512').update(fs.readFileSync(artifact)).digest('base64')
      if (file.size !== installer.size) errors.push(`Installer size does not match ${feedName}`)
      if (file.sha512 !== actual) errors.push(`Installer SHA-512 does not match ${feedName}`)
      if ('sha512' in feed && feed.sha512 !== actual) errors.push(`${feedName} legacy SHA-512 does not match installer`)
    }
  }
  if ('path' in feed && feed.path !== exe) errors.push(`${feedName} legacy path must point to ${exe}`)
  return errors
}

export const inspectBetaArtifacts = inspectArtifacts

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
  const changed = execFileSync('git', ['status', '--porcelain=v1', '--untracked-files=all'], { cwd: root, encoding: 'utf8' })
  if (changed.trim()) throw new Error('Beta candidate builds require a clean, committed checkout')
  return execFileSync('git', ['rev-parse', 'HEAD'], { cwd: root, encoding: 'utf8' }).trim()
}

export function requireMirrorTag(tag, commit, repository = `https://github.com/${publicRepo}.git`) {
  releaseTrack(tag)
  const ref = `refs/tags/${tag}`
  const peeled = `${ref}^{}`
  // First run fetches the exact commit stamped into the package. A tag in the
  // development repository (or only on disk) cannot supply that commit.
  const result = spawnSync('git', [
    '-c', 'credential.helper=', '-c', 'credential.interactive=false', '-c', 'core.askPass=',
    '-c', 'http.extraHeader=', 'ls-remote', '--exit-code', '--', repository, ref, peeled
  ], {
    cwd: root, encoding: 'utf8', timeout: 15_000, windowsHide: true,
    env: { ...process.env, GIT_TERMINAL_PROMPT: '0', GIT_ASKPASS: '' }
  })
  if (result.status !== 0) {
    throw new Error(`Cannot read ${tag} from the public runtime mirror; make the reviewed source tag publicly accessible before building`)
  }
  const [tagged] = result.stdout.trim().split(/\r?\n/).filter(line => line.endsWith(`\t${peeled}`))
  const match = tagged ?? result.stdout.trim().split(/\r?\n/).find(line => line.endsWith(`\t${ref}`))
  if (match?.split('\t')[0] !== commit) {
    throw new Error(`Source checkout does not match ${tag} on the public runtime mirror; build from the tagged mirror revision`)
  }
}

export function inspectPackagedApp(directory, version, expectedCommit, track = 'beta') {
  const expected = track === 'stable' ? { packageName: 'Aro', channel: 'latest' } : { packageName: 'AroBeta', channel: 'beta' }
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
      if (metadata.name !== expected.packageName) {
        errors.push(`Embedded ${track} package name is not ${expected.packageName}: ${metadata.name}`)
      }
    } catch (error) {
      errors.push(`Unable to inspect packaged application: ${error.message}`)
    }
  }
  if (!fs.existsSync(update)) {
    errors.push('Missing packaged app-update.yml')
  } else {
    const feed = readFeed(update, errors, 'updater configuration (app-update.yml)')
    if (feed) {
      if (feed.channel !== expected.channel) errors.push(`Packaged updater channel is not ${expected.channel}`)
      if (feed.provider !== 'github' || feed.owner !== publicOwner || feed.repo !== publicName
        || ('host' in feed && feed.host !== 'github.com')
        || ('protocol' in feed && feed.protocol !== 'https')
        || ('private' in feed && feed.private !== false)) {
        errors.push(`Packaged updater points away from ${publicRepo}`)
      }
    }
  }
  if (expectedCommit) {
    try {
      const stamp = JSON.parse(fs.readFileSync(path.join(resources, 'install-stamp.json'), 'utf8'))
      if (stamp?.commit !== expectedCommit || stamp.dirty !== false) {
        errors.push('Packaged install stamp does not match the clean tagged mirror checkout')
      }
    } catch (error) {
      errors.push(`Unable to verify packaged install stamp: ${error.message}`)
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
  if (result.status !== 0) throw new Error('Installer signature is not valid; refusing to certify this candidate')
  console.log('Authenticode:', result.stdout.trim())
}

// The owner can choose to ship an unsigned build (Windows SmartScreen then warns
// on install). Every other packaging check still runs; only the Authenticode
// check is skipped, and only when --allow-unsigned is passed explicitly.
export function signatureGate(artifact, allowUnsigned, verify = verifyWindowsSignature) {
  if (!allowUnsigned) {
    verify(artifact)
    return 'signed'
  }
  console.warn('WARNING: --allow-unsigned: skipping the Authenticode check. Release notes must say the installer is unsigned.')
  return 'unsigned'
}

export function main(argv = process.argv.slice(2)) {
  const index = argv.indexOf('--tag')
  const tag = index < 0 ? '' : argv[index + 1]
  const release = releaseTrack(tag)
  const { version, track } = release
  const dryRun = argv.includes('--dry-run')
  const build = argv.includes('--build')
  const verify = argv.includes('--verify')
  const allowUnsigned = argv.includes('--allow-unsigned')
  if ([dryRun, build, verify].filter(Boolean).length !== 1) {
    throw new Error('Choose exactly one: --dry-run, --build, or --verify')
  }
  const relOutput = track === 'beta' ? `build/release-beta-${version}` : `build/release-${version}`
  const directory = path.join(appDir, relOutput)
  const flags = [
    '--win', 'nsis', '--x64',
    `-c.extraMetadata.version=${version}`,
    `-c.directories.output=${relOutput}`
  ]
  const env = { ...process.env, HERMES_PAYLOAD_TAG: tag, HERMES_PAYLOAD_VERSION: version,
    HERMES_DESKTOP_VARIANT: '', ARO_DESKTOP_VARIANT: '', HERMES_BUILD_COMMIT: '',
    // NSIS only: the MSIX release manifest needs the out-of-store signing identity.
    [release.nsisOnlyEnv]: '1',
    ARO_RELEASE_REPOSITORY: publicRepo }
  console.log(`OLYQA ${track} candidate:`, tag, 'output:', directory)
  if (dryRun) {
    console.log('Environment: HERMES_PAYLOAD_TAG=' + tag)
    console.log('Build command: npm run build --workspace apps/desktop')
    console.log('Package command: npm run builder --workspace apps/desktop -- ' + flags.join(' '))
    return 0
  }
  let commit
  if (build) {
    if (process.platform !== 'win32') throw new Error('The NSIS installer must be built on Windows')
    commit = requireCleanGit()
    requireMirrorTag(tag, commit)
    console.log('Tagged mirror source commit:', commit)
    // The caller's CI revision may belong to the development repository, not this checkout.
    delete env.GITHUB_SHA
    // electron-builder can create an empty target directory before a failed
    // packaging step. Retry only if it is actually empty: never overwrite an
    // existing executable, update feed, or other candidate bytes.
    if (fs.existsSync(directory) && (!fs.statSync(directory).isDirectory() || fs.readdirSync(directory).length)) {
      throw new Error('Output directory contains prior candidate bytes; never overwrite a candidate')
    }
    run('npm.cmd', ['run', 'build', '--workspace', 'apps/desktop'], env)
    run('npm.cmd', ['run', 'builder', '--workspace', 'apps/desktop', '--', ...flags], env)
  }
  const errors = [...inspectArtifacts(directory, tag), ...inspectPackagedApp(directory, version, commit, track)]
  if (errors.length) throw new Error(errors.join('; '))
  const signature = signatureGate(path.join(directory, expectedArtifact(version)), allowUnsigned)
  console.log(signature === 'signed'
    ? `PASS: ${track} version, feed, digest, and Authenticode signature`
    : `PASS (UNSIGNED): ${track} version, feed and digest; Authenticode check skipped by --allow-unsigned`)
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
