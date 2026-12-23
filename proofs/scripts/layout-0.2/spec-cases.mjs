// Rewrites proofs/layout/spec-cases-0.2.json from a carve checkout: every C2-B clause case the container model can read.
//   node scripts/layout-0.2/spec-cases.mjs <carve checkout> <commit>
import { execFileSync } from 'node:child_process'
import { writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { shapesOf } from './containers.mjs'

/** The cases of the clause case files with these texts, by case number. */
export const mergedCases = texts => texts.flatMap(text => JSON.parse(text).cases)
  .sort((a, b) => Number(a.id.slice(3)) - Number(b.id.slice(3)))

export function layoutCases(cases) {
  const seen = new Set()
  return cases.filter(({ clauses, input }) => {
    const body = typeof input === 'string' && clauses.some(c => c.startsWith('C2-B-')) && shapesOf(input)
    const key = JSON.stringify(body)
    return body && !seen.has(key) && seen.add(key)
  }).map(({ id, input }) => ({ id, input }))
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [checkout, commit] = process.argv.slice(2)
  const git = (...args) => execFileSync('git', ['-C', checkout, ...args], { encoding: 'utf8', maxBuffer: 1 << 28 })
  // One file per lead clause; specifications up to 0.2.3 hold one clause-cases.json.
  const directory = 'spec/0.2/conformance/clause-cases'
  const split = git('ls-tree', '--name-only', commit, `${directory}/`).split('\n').filter(name => name.endsWith('.json'))
  const path = split.length ? directory : `${directory}.json`
  const cases = mergedCases((split.length ? split : [path]).map(name => git('show', `${commit}:${name}`)))
  const kept = layoutCases(cases)
  writeFileSync(new URL('../../proofs/layout/spec-cases-0.2.json', import.meta.url),
    JSON.stringify({ repository: 'https://github.com/markup-carve/carve', revision: commit, path, cases: kept }, null, 2) + '\n')
  console.log(`${kept.length} of ${cases.length} clause cases kept.`)
}
