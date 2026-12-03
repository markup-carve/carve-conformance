// The website's view of the `compat:0.2` report: totals, every difference and every declaration, without the passing rows.
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'

const hash = path => createHash('sha256').update(readFileSync(path)).digest('hex')

export function validateReport02(report) {
  assert.equal(report.schemaVersion, 1, 'Unsupported Carve 0.2 report')
  assert.ok(report.generatedAt, 'The Carve 0.2 report has no measurement time')
  assert.equal(report.schema?.sha256, hash('resources/ast-schema-0.2.json'), '0.2 schema changed after this report was measured')
  assert.equal(report.engineConfigSha256, hash('resources/engines.json'), 'Engine pins changed after the Carve 0.2 measurement')
  for (const file of ['external-compat/cases.json', 'external-compat/losses.json', 'external-compat/cases-0.2.json', 'declared-0.2.json']) assert.equal(report.fixtureHashes?.[file], hash(`tests/${file}`), `${file} changed after this report was measured`)
  for (const status of ['passed', 'declared', 'pending', 'failed']) assert.equal(report.rows.filter(r => r.status === status).length, report[status], `Inconsistent ${status} count in the Carve 0.2 report`)
}

const tally = (rows, key) => rows.reduce((out, row) => ({ ...out, [key(row)]: (out[key(row)] ?? 0) + 1 }), {})

export function summary02(report) {
  const m = report.measurements ?? {}
  const unsolved = row => Object.values(row.native ?? {}).some(r => ['mismatch', 'failed'].includes(r.status))
  const suite = (s, examples) => s && { examples, totals: s.nativeTotals, declarations: s.declarations, mismatches: s.rows.filter(unsolved).map(r => ({ example: r.example, section: r.section, input: r.input, expectedHtml: r.expectedHtml, native: r.native })), disagreements: s.disagreements.map(d => ({ example: d.example, section: d.section, stage: d.stage, input: d.input, status: d.status, outputs: d.outputs })) }
  return {
    schemaVersion: 1,
    generatedAt: report.generatedAt,
    spec: { repository: report.schema.repository, revision: report.schema.revision },
    engines: { javascript: report.engine, ...Object.fromEntries(Object.entries(report.engines?.engines ?? {}).map(([id, e]) => [id, e.metadata])) },
    totals: { passed: report.passed, declared: report.declared, pending: report.pending, failed: report.failed },
    tools: report.selected.map(tool => {
      const rows = report.rows.filter(r => r.tool === tool)
      return { tool, supported: tally(rows.filter(r => r.kind === 'supported'), r => r.status), losses: tally(rows.filter(r => r.kind === 'loss'), r => r.status), retired: tally(rows.filter(r => r.kind === 'retired-loss'), r => r.status) }
    }),
    notable: report.rows.filter(r => r.status !== 'passed').map(r => ({ tool: r.tool, case: r.case, status: r.status, error: r.error, declared: r.declared ?? r.pending })),
    agreement: report.engines && { calls: report.engines.requests, engines: Object.fromEntries(Object.entries(report.engines.engines).map(([id, e]) => [id, { agrees: e.agrees, byCall: e.byCall, differences: e.differences }])) },
    importers: Object.fromEntries(Object.entries(report.importers ?? {}).map(([id, i]) => [id, { imports: i.imports, byFormat: i.byFormat, contradictions: i.contradictions, refused: i.refused }])),
    commonmark: suite(m.commonmark, m.commonmark?.spec.examples),
    djot: suite(m.djot, m.djot?.suite.examples),
    sourceAgreement: m['source-agreement'] && { sources: m['source-agreement'].rows.length, agree: m['source-agreement'].rows.filter(r => r.semanticAgreement && r.htmlAgreement).length },
    roundtrip: m.roundtrip && { chains: m.roundtrip.chains.map(c => ({ ...c, ...m.roundtrip.summary[c.id].meaning })) },
  }
}
