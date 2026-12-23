// node e2e/design/diff-computed.mjs <beforeDir> <afterDir>  - lists elements whose computed style changed.
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

const [before, after] = process.argv.slice(2)
const PROPS = process.env.PROPS?.split(',')
let total = 0

for (const file of readdirSync(before).filter(f => f.endsWith('.json'))) {
  const a = JSON.parse(readFileSync(join(before, file), 'utf8'))
  const b = JSON.parse(readFileSync(join(after, file), 'utf8'))
  const diffs = []

  for (const key of Object.keys(a)) {
    if (b[key] === undefined) {
      diffs.push(`${key}: gone`)
    } else if (a[key] !== b[key]) {
      const av = a[key].split('|')
      const bv = b[key].split('|')
      const changed = av.map((v, i) => (v === bv[i] ? null : `#${i}: ${v} -> ${bv[i]}`)).filter(Boolean)

      diffs.push(`${key}: ${changed.slice(0, 3).join('; ')}`)
    }
  }

  for (const key of Object.keys(b)) {
    if (a[key] === undefined) {
      diffs.push(`${key}: new`)
    }
  }

  total += diffs.length
  console.log(`${file}: ${Object.keys(a).length} elements, ${diffs.length} changed`)
  diffs.slice(0, 15).forEach(d => console.log('   ', d.slice(0, 220)))
}

console.log(total === 0 ? 'IDENTICAL' : `${total} differences`)
process.exitCode = total === 0 ? 0 : 1
