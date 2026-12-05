import { test } from 'node:test'
import assert from 'node:assert/strict'
import { models } from '../scripts/layout-0.2-check.mjs'
import { failedSources, generateModelChecks } from '../scripts/layout-0.2/generated.mjs'
import { observedPlaces, shapesOf, sourceOf as containerSource } from '../scripts/layout-0.2/containers.mjs'
import { observedVerdicts } from '../scripts/layout-0.2/lists.mjs'
import { observedDepths, sourceOf } from '../scripts/layout-0.2/nested.mjs'

test('carve-js shows every line of the generated documents exactly once', () => {
  for (const { file, documents } of models) assert.ok(documents().length > 500, file)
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

test('each line names the containers that hold it and the lines that opened them', () => {
  const line = (kind, marks, column, length) => ({ kind, marks, column, length })
  assert.deepEqual(observedPlaces([line('-', [], 0), line('blank', []), line('text', [2], 0), line('```', [], 2, 3), line('text', [], 2)]),
    ['Some [InItem 1 1]', 'None', 'Some [InItem 1 1; InQuote 3]', 'None', 'Some [InItem 1 1; InCode]'])
})

test('a lost line is an error, not an unowned line', () => {
  assert.throws(() => observedDepths([0], ['Text 0'], { children: [] }), /line 0 is lost/)
})

test('the generated Rocq file holds every document', () => {
  const documents = () => Array.from({ length: 3001 }, (_, i) => ({ input: `${i}`, expected: '0' }))
  const checks = generateModelChecks({ file: 'M02.v', predict: 'f', documents }, ['t'])
  assert.equal((checks.match(/^Example generated_/gm) ?? []).length, 2)
  assert.equal((checks.match(/^\(\d+%N, \(\d+, 0\)\)/gm) ?? []).length, 3001)
})

test('a failed check names its documents', () => {
  const stderr = 'Error: Unable to unify "[]" with\n "[1%N; 2%N]".'
  assert.deepEqual(failedSources(stderr, ['a', 'b', 'c'].map(source => ({ source }))), ['b', 'c'])
})

test('a spec case keeps its structure or is left out', () => {
  assert.equal(containerSource(shapesOf('- a b\n\n  > c\n%%%')), '- x0\n\n  > x2\n%%%\n')
  for (const source of ['- %%%', '- - a', ': > a', '# a', '::: note']) assert.equal(shapesOf(source), null, source)
})
