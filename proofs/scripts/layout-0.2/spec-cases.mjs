// Rewrites proofs/layout/spec-cases-0.2.json from a carve checkout: every C2-B clause case the container model can read.
//   node scripts/layout-0.2/spec-cases.mjs <carve checkout> <commit>
import { execFileSync } from 'node:child_process'
import { writeFileSync } from 'node:fs'
import { shapesOf } from './containers.mjs'

const [checkout, commit] = process.argv.slice(2)
const path = 'spec/0.2/conformance/clause-cases.json'
const { cases } = JSON.parse(execFileSync('git', ['-C', checkout, 'show', `${commit}:${path}`], { maxBuffer: 1 << 28 }))
const seen = new Set()
const kept = cases.filter(({ clauses, input }) => {
  const body = typeof input === 'string' && clauses.some(c => c.startsWith('C2-B-')) && shapesOf(input)
  const key = JSON.stringify(body)
  return body && !seen.has(key) && seen.add(key)
}).map(({ id, input }) => ({ id, input }))
writeFileSync(new URL('../../proofs/layout/spec-cases-0.2.json', import.meta.url),
  JSON.stringify({ repository: 'https://github.com/markup-carve/carve', revision: commit, path, cases: kept }, null, 2) + '\n')
console.log(`${kept.length} of ${cases.length} clause cases kept.`)
