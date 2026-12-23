#!/usr/bin/env node
// Reconcile and audit all repository markdown documentation outside website/, locales/, node_modules/
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, isAbsolute, join, relative, resolve, sep } from 'node:path';

const git = (...args) => spawnSync('git', args, { encoding: 'utf8' });
const top = git('rev-parse', '--show-toplevel');
if (top.status !== 0) {
  console.error('Run inside git repo.');
  process.exit(1);
}
const ROOT = resolve(top.stdout.trim());
process.chdir(ROOT);

const args = process.argv.slice(2);
const checkStale = args.includes('--check-stale');
const staleDaysIdx = args.indexOf('--stale-days');
const maxStaleDays = staleDaysIdx !== -1 && args[staleDaysIdx + 1] ? parseInt(args[staleDaysIdx + 1], 10) : 90;

const files = git('ls-files', '*.md', ':!:website/*', ':!:locales/*', ':!:node_modules/*')
  .stdout.trim().split('\n').map(s => s.trim().replace(/\\/g, '/')).filter(Boolean);

console.log(`Found ${files.length} markdown files to reconcile.`);

const today = new Date().toISOString().split('T')[0];
const todayMs = new Date(today).getTime();
const rows = [];
const linkErrors = [];
const outOfRepoTargets = [];
const staleDocs = [];

// Preserve curated metadata. A registry generation is not proof that a document's
// content was reviewed, so missing dates must never be replaced with today's date.
const existingRegistryRows = new Map();
if (existsSync('.agent/aro-program/DOCS-REGISTRY.md')) {
  const regContent = readFileSync('.agent/aro-program/DOCS-REGISTRY.md', 'utf8');
  for (const line of regContent.split('\n')) {
    if (!line.startsWith('| `')) continue;
    const parts = line.split('|').map(s => s.trim());
    if (parts.length < 7) continue;
    const file = parts[1].replace(/^`|`$/g, '');
    if (!file) continue;
    existingRegistryRows.set(file, {
      status: parts[3] || 'UNVERIFIED',
      supersededBy: parts[4] || '-',
      ownerPhase: parts[5] || '-',
      verified: /^\d{4}-\d{2}-\d{2}$/.test(parts[6]) ? parts[6] : '-',
    });
  }
}

function stripMarkdownCode(source) {
  const lines = source.split('\n');
  let fence = null;
  const withoutFences = lines.map(line => {
    const marker = line.match(/^\s{0,3}(`{3,}|~{3,})/);
    if (!fence && marker) {
      fence = { char: marker[1][0], length: marker[1].length };
      return '';
    }
    if (fence) {
      const close = line.match(/^\s{0,3}(`{3,}|~{3,})\s*$/);
      if (close && close[1][0] === fence.char && close[1].length >= fence.length) {
        fence = null;
      }
      return '';
    }
    return line;
  }).join('\n');
  return withoutFences.replace(/(`+)[^\n]*?\1/g, span => span.replace(/[^\n]/g, ' '));
}

function isIgnoredTarget(target) {
  return !target
    || /^(?:https?:|mailto:|tel:|file:|data:|javascript:|conversation:|\/\/)/i.test(target)
    || target.startsWith('#')
    || /^(?:TODO|TBD|FIXME|url$|path\/to\/|your[-_ ]|\.\.\.)/i.test(target)
    || /\$\{[^}]+\}|\{\{[^}]+\}\}|<[^>]+>/.test(target);
}

function isUpstreamReference(file, target) {
  // These paths are intentionally relative to external source trees, not this repo:
  // generated third-party notices retain upstream project file references, and the
  // Unsloth skill mirrors root-relative links from Unsloth's documentation site.
  return file === 'docs/research/intake/2026-10-30/licenses/deepseek-harness/THIRD_PARTY_NOTICES.md'
    || (file.startsWith('optional-skills/mlops/training/unsloth/') && target.startsWith('/'));
}

function findCaseInsensitivePath(targetPath) {
  const rel = relative(ROOT, targetPath);
  let current = ROOT;
  for (const segment of rel.split(/[\\/]/).filter(Boolean)) {
    let entries;
    try {
      entries = readdirSync(current);
    } catch {
      return null;
    }
    const found = entries.find(entry => entry.toLowerCase() === segment.toLowerCase());
    if (!found) return null;
    current = join(current, found);
  }
  return current;
}

for (const file of files) {
  if (file === '.agent/aro-program/DOCS-REGISTRY.md') continue;
  
  const content = readFileSync(file, 'utf8');
  const lines = content.split('\n');
  const firstLine = lines[0] || '';
  
  // Extract title
  let title = '';
  for (const line of lines.slice(0, 10)) {
    if (line.startsWith('# ')) {
      title = line.replace(/^#\s+/, '').trim();
      break;
    }
  }
  if (!title) {
    title = file.split('/').pop().replace(/\.md$/, '');
  }
  // Sanitize title for markdown table
  title = title.replace(/\|/g, '-').replace(/`/g, '');
  if (title.length > 50) title = title.slice(0, 47) + '...';

  // Infer only what can be established from the path or document marker.
  // Existing registry metadata remains the curated source of truth.
  let status = 'UNVERIFIED';
  let supersededBy = '-';
  let ownerPhase = 'P10';

  if (firstLine.includes('SUPERSEDED')) {
    status = 'SUPERSEDED';
    const match = firstLine.match(/SUPERSEDED by ([^\s]+)/);
    if (match) supersededBy = match[1];
  } else if (file.startsWith('.agent/archive/') || file.startsWith('docs/archive/')) {
    status = 'ARCHIVED';
  } else if (file.startsWith('.agent/hermes-ui-port/')) {
    status = 'ARCHIVED';
    ownerPhase = 'P0-P7';
  } else if (file.startsWith('port/')) {
    status = 'ARCHIVED';
    ownerPhase = 'P0-P7';
  } else if (file.startsWith('.agent/aro-design-system/')) {
    ownerPhase = 'P8';
  } else if (file.startsWith('.agent/aro-ux-assembly/')) {
    ownerPhase = 'P9';
  } else if (file.startsWith('.agent/aro-program/phases/P10')) {
    ownerPhase = 'P10';
  } else if (file.startsWith('.agent/aro-program/phases/P11')) {
    ownerPhase = 'P11';
  } else if (file.startsWith('.agent/aro-program/phases/P12')) {
    ownerPhase = 'P12';
  } else if (file.startsWith('.agent/aro-program/phases/P13')) {
    ownerPhase = 'P13';
  } else if (file.startsWith('.agent/aro-program/phases/P14')) {
    ownerPhase = 'P14';
  } else if (file.startsWith('.agent/aro-program/phases/P15')) {
    ownerPhase = 'P15';
  } else if (file.startsWith('.agent/aro-program/phases/P16')) {
    ownerPhase = 'P16';
  } else if (file.startsWith('.agent/aro-program/phases/P17')) {
    ownerPhase = 'P17';
  } else if (file.startsWith('skills/')) {
    ownerPhase = 'P13';
  } else if (file.startsWith('docs/brand/')) {
    ownerPhase = 'P16';
  } else if (file.startsWith('docs/research/')) {
    ownerPhase = 'P10/P12';
  } else if (file.startsWith('docs/adr/')) {
    ownerPhase = 'P10';
  } else if (file.startsWith('apps/desktop/DESIGN.md')) {
    ownerPhase = 'P8/P14';
  } else if (file.startsWith('apps/desktop/LAYOUT-UX.md')) {
    ownerPhase = 'P9/P14';
  } else if (file.startsWith('apps/desktop/')) {
    ownerPhase = 'P11';
  } else if (file === 'SECURITY.md') {
    ownerPhase = 'P15';
  } else if (file === 'AGENTS.md') {
    ownerPhase = 'P10/P17';
  } else if (file === 'docs/operations.md') {
    ownerPhase = 'P17';
  }

  const existing = existingRegistryRows.get(file);
  if (!firstLine.includes('SUPERSEDED') && existing?.status && existing.status !== '-') {
    status = existing.status;
  }
  if (existing?.supersededBy && existing.supersededBy !== '-') {
    supersededBy = existing.supersededBy;
  }
  if (existing?.ownerPhase && existing.ownerPhase !== '-') {
    ownerPhase = existing.ownerPhase;
  }

  const verifiedDate = existing?.verified || '-';
  if (status === 'ACTIVE' && verifiedDate === '-') {
    status = 'UNVERIFIED';
  }

  // Check inline Markdown links/images only. Reference-style links and raw HTML
  // links are outside this scanner's supported syntax.
  const scanContent = stripMarkdownCode(content);
  const linkRegex = /!?\[([^\]]+)\]\(\s*(?:<([^>]+)>|([^\s)]+))(?:\s+["'][^)]*["'])?\s*\)/g;
  let match;
  while ((match = linkRegex.exec(scanContent)) !== null) {
    const rawTarget = (match[2] || match[3] || '').trim();
    if (isIgnoredTarget(rawTarget) || isUpstreamReference(file, rawTarget)) continue;

    let targetPath = rawTarget.split(/[?#]/, 1)[0];
    try {
      targetPath = decodeURIComponent(targetPath);
    } catch {
      // Keep the original path when a percent-escape is malformed.
    }
    if (!targetPath) continue;

    const resolvedPath = resolve(
      ROOT,
      targetPath.startsWith('/') ? targetPath.slice(1) : join(dirname(file), targetPath),
    );
    const relativeTarget = relative(ROOT, resolvedPath);
    if (isAbsolute(relativeTarget) || relativeTarget === '..' || relativeTarget.startsWith('..' + sep)) {
      outOfRepoTargets.push({ file, target: rawTarget });
      continue;
    }

    const caseMatch = findCaseInsensitivePath(resolvedPath);
    if (caseMatch) {
      const requested = relative(ROOT, resolvedPath).replace(/\\/g, '/');
      const actual = relative(ROOT, caseMatch).replace(/\\/g, '/');
      if (requested !== actual) {
        linkErrors.push({
          file,
          target: rawTarget,
          text: match[1],
          suggestion: actual,
          kind: 'case mismatch',
        });
      }
    } else if (!existsSync(resolvedPath)) {
      linkErrors.push({ file, target: rawTarget, text: match[1], kind: 'missing target' });
    }
  }

  if (verifiedDate !== '-') {
    const ageDays = Math.floor((todayMs - new Date(verifiedDate).getTime()) / (1000 * 60 * 60 * 24));
    if (ageDays > maxStaleDays) {
      staleDocs.push({ file, verifiedDate, ageDays });
    }
  }

  rows.push({
    file,
    topic: title,
    status,
    supersededBy,
    ownerPhase,
    verified: verifiedDate
  });
}

// Generate registry markdown
let registryMd = `# Docs registry (managed via .agent/aro-program/tools/reconcile-docs.mjs)

Total registered documents: ${rows.length}
Last registry/link scan: ${today}

| Path | Topic | Status | Superseded by | Owner phase | Verified (date) |
| --- | --- | --- | --- | --- | --- |
`;

for (const r of rows) {
  registryMd += `| \`${r.file}\` | ${r.topic} | ${r.status} | ${r.supersededBy} | ${r.ownerPhase} | ${r.verified} |\n`;
}

writeFileSync('.agent/aro-program/DOCS-REGISTRY.md', registryMd, 'utf8');
console.log('DOCS-REGISTRY.md written successfully.');
const unverifiedCount = rows.filter(row => row.status === 'UNVERIFIED').length;
console.log(`Registry: ${rows.length} documents; ${unverifiedCount} unverified.`);
console.log(`Inline Markdown link audit: ${linkErrors.length} unresolved targets; ${outOfRepoTargets.length} out-of-repository targets excluded.`);
if (linkErrors.length > 0) {
  console.log('Unresolved link candidates:');
  for (const err of linkErrors) {
    const suggestion = err.suggestion ? ` (case-correct path: ${err.suggestion})` : '';
    console.log(`  ${err.kind} in ${err.file}: [${err.text}](${err.target})${suggestion}`);
  }
}

if (checkStale) {
  console.log(`Unverified documents: ${unverifiedCount} (no verified date or explicit verification status).`);
  const datedCount = rows.filter(row => row.verified !== '-').length;
  console.log(`\nStale docs check (threshold: >${maxStaleDays} days):`);
  if (staleDocs.length === 0) {
    console.log(`✓ All ${datedCount} dated documents are within ${maxStaleDays} days; ${unverifiedCount} remain unverified.`);
  } else {
    console.log(`Found ${staleDocs.length} stale documents:`);
    for (const d of staleDocs.slice(0, 15)) {
      console.log(`  - ${d.file}: verified ${d.verifiedDate} (${d.ageDays} days ago)`);
    }
  }
}
