import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { fileURLToPath } from 'node:url'
import { measure } from '../scripts/spans-0.2.mjs'

test('the pinned JS engine reproduces the recorded tree and HTML span results', async () => {
  const checkout = fileURLToPath(new URL('../node_modules/@markup-carve/carve-next2/', import.meta.url))
  const record = JSON.parse(readFileSync(new URL('../resources/spans-0.2.json', import.meta.url)))
  assert.deepEqual(await measure(checkout), record.measured)
})
