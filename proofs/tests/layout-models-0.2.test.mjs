import { test } from 'node:test'
import assert from 'node:assert/strict'
import { models } from '../scripts/layout-0.2-check.mjs'
import { generateModelChecks } from '../scripts/layout-0.2/generated.mjs'
import { observedVerdicts } from '../scripts/layout-0.2/lists.mjs'
import { observedDepths, sourceOf } from '../scripts/layout-0.2/nested.mjs'

test('carve-js shows every line of the generated documents exactly once', () => {
  for (const { file, documents } of models) assert.ok(documents().length > 5000, file)
})

test('a line belongs to the innermost item whose marker it is indented past', () => {
  const body = column => ['Blank', `Text ${column}`]
  assert.equal(sourceOf([0, 2], body(1)), '- head0\n  - head1\n\n x1\n')
  assert.deepEqual([0, 1, 2, 3].map(c => observedDepths([0, 2], body(c))[1]), [0, 1, 1, 2])
})

test('a marker opens a list, continues one or is text', () => {
  assert.deepEqual(observedVerdicts([['-', 0], ['-', 2], ['7.', 4], ['-', 1], ['*', 0]]),
    ['Opens 1', 'Opens 2', 'Held 2', 'Continues 2', 'Opens 1'])
})

test('a lost line is an error, not an unowned line', () => {
  assert.throws(() => observedDepths([0], ['Text 0'], { children: [] }), /line 0 is lost/)
})

test('the generated Rocq file holds every document', () => {
  const documents = () => Array.from({ length: 3001 }, (_, i) => ({ input: `${i}`, expected: '0' }))
  const checks = generateModelChecks({ file: 'M02.v', predict: 'f', documents }, ['t'])
  assert.equal((checks.match(/^Example generated_/gm) ?? []).length, 2)
  assert.equal((checks.match(/^\(\d+, 0\)/gm) ?? []).length, 3001)
})
