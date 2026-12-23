import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { readdirSync, readFileSync } from 'node:fs'
import test from 'node:test'
import { layoutCases, mergedCases } from '../scripts/layout-0.2/spec-cases.mjs'
import { engine, spec } from '../proofs/layout/cases-0.2.mjs'

const root = new URL('../../', import.meta.url)
const read = path => readFileSync(new URL(path, root), 'utf8')
const json = path => JSON.parse(read(path))

test('the 0.2 layout cases and compatibility schema use the pinned specification', () => {
  const revision = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: new URL('spec/', root), encoding: 'utf8' }).trim()
  const schema = json('compat/resources/provenance-0.2.json')
  const traces = json('proofs/proofs/layout/spec-cases-0.2.json')
  for (const commit of [spec.commit, schema.revision, traces.revision]) assert.equal(commit, revision)
  assert.equal(read('compat/resources/ast-schema-0.2.json'), read(`spec/${schema.path}`))
  // A directory with one file per lead clause; specifications up to 0.2.3 hold one clause-cases.json.
  const files = traces.path.endsWith('.json') ? [traces.path]
    : readdirSync(new URL(`spec/${traces.path}`, root)).filter(name => name.endsWith('.json')).map(name => `${traces.path}/${name}`)
  assert.deepEqual(traces.cases, layoutCases(mergedCases(files.map(name => read(`spec/${name}`)))))
})

test('both 0.2 lanes lock the layout reference engine', () => {
  for (const [lane, name] of [['proofs', engine.package], ['compat', '@markup-carve/carve-next2']]) {
    const entry = json(`${lane}/package-lock.json`).packages[`node_modules/${name}`]
    assert.equal(entry.version, spec.ref)
    assert.equal(entry.resolved.split('#')[1], engine.commit)
  }
})
