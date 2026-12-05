import { test } from 'node:test'
import assert from 'node:assert/strict'
import { bodies, chains, generateNestedChecks, observedDepths, sourceOf } from '../scripts/layout-nested-0.2.mjs'

test('carve-js places every line of the generated nested lists once', () => {
  for (const chain of chains) for (const body of bodies) observedDepths(chain, body)
})

test('a line belongs to the innermost item whose marker it is indented past', () => {
  const body = column => ['Blank', `Text ${column}`]
  assert.equal(sourceOf([0, 2], body(1)), '- head0\n  - head1\n\n line1\n')
  assert.deepEqual([0, 1, 2, 3].map(c => observedDepths([0, 2], body(c))[1]), [0, 1, 1, 2])
})

test('a lost line is an error, not an unowned line', () => {
  assert.throws(() => observedDepths([0], ['Text 0'], { children: [] }), /line0 found 0 times/)
})

test('the generated Rocq file covers every document', () => {
  const checks = generateNestedChecks(['t'], (chain, body) => body.map(() => 0))
  assert.equal((checks.match(/^Example nested02_/gm) ?? []).length, chains.length)
  assert.equal((checks.match(/^\(\[/gm) ?? []).length, chains.length * bodies.length)
})
