import assert from 'node:assert/strict'
import test from 'node:test'
import { reportHeader, runCompat, cases02 } from '../scripts/compat/check-0.2.mjs'
import { summary02, validateReport02 } from '../scripts/compat/site-0.2.mjs'

const rows = await runCompat({ tools: ['mdast'], cases: cases02().filter(c => ['heading-and-unicode', 'bare-reference-definition'].includes(c.id)) })
const report = reportHeader(rows, ['mdast'])

test('the site accepts a fresh 0.2 report and refuses a stale or inconsistent one', () => {
  validateReport02(report)
  for (const change of [{ schemaVersion: 2 }, { generatedAt: undefined }, { engineConfigSha256: 'x' }, { fixtureHashes: { ...report.fixtureHashes, 'external-compat/losses.json': 'x' } }, { schema: { ...report.schema, sha256: 'x' } }, { passed: 9 }]) assert.throws(() => validateReport02({ ...report, ...change }))
})

test('the summary keeps totals and differences without the passing rows', () => {
  const summary = summary02(report)
  assert.deepEqual(summary.tools, [{ tool: 'mdast', supported: { passed: 1, declared: 1 }, losses: {}, retired: {} }])
  assert.deepEqual(summary.notable.map(r => [r.case, r.status]), [['bare-reference-definition', 'declared']])
  assert.match(summary.notable[0].declared.clause, /^C2-/)
  assert.equal(summary.engines.javascript.revision, report.engine.revision)
})
