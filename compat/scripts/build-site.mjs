import { readFileSync, mkdirSync, cpSync, writeFileSync, existsSync, rmSync } from 'node:fs'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { validateHtmlSuite } from './compat/validate-html-suite.mjs'
import { validateDjotTests, loadDjotDeclarations, djotCommit, djotSha256 } from './compat/djot-tests.mjs'
import { validateDeclarations } from './compat/commonmark-spec.mjs'
import { validateSourceAgreement } from './compat/source-agreement.mjs'
import { summary02, validateReport02 } from './compat/site-0.2.mjs'
let reportPath = 'reports/latest.json', commonmarkPath = 'reports/commonmark.json', djotPath = 'reports/djot.json', roundtripPath = 'reports/roundtrip.json', positional = false
for (const arg of process.argv.slice(2)) {
  if (arg.startsWith('--commonmark=') && arg.slice('--commonmark='.length)) commonmarkPath = arg.slice('--commonmark='.length)
  else if (arg.startsWith('--djot=') && arg.slice('--djot='.length)) djotPath = arg.slice('--djot='.length)
  else if (arg.startsWith('--roundtrip=') && arg.slice('--roundtrip='.length)) roundtripPath = arg.slice('--roundtrip='.length)
  else if (!arg.startsWith('-') && !positional) { reportPath = arg; positional = true }
  else throw new Error(`Unknown argument: ${arg}`)
}
const report = JSON.parse(readFileSync(reportPath))
assert.equal(report.schemaVersion, 1)
assert.ok(report.generatedAt && report.engine && report.schema, 'Generate a fresh provenance-bearing report before building the site')
assert.equal(report.rows.length, report.passed + report.failed)
assert.equal(report.rows.filter(r => r.status === 'passed').length, report.passed)
assert.equal(report.rows.filter(r => r.status === 'failed').length, report.failed)
assert.ok(report.rows.every(r => report.selected.includes(r.tool)))
const hash = path => createHash('sha256').update(readFileSync(path)).digest('hex')
assert.equal(report.schema.sha256, hash('resources/ast-schema.json'), 'Schema changed after this report was measured')
for (const file of ['cases.json', 'losses.json']) assert.equal(report.fixtureHashes?.[file], hash(`tests/external-compat/${file}`), `${file} changed after this report was measured`)
if(report.engineConfigSha256)assert.equal(report.engineConfigSha256,hash('resources/engines.json'),'Engine pins changed after this report was measured')
if (Object.hasOwn(report, 'importerAssessmentSha256')) assert.equal(report.importerAssessmentSha256, hash('resources/importer-assessment.json'), 'Importer assessment changed after this report was measured')
const sourceAgreementPath = 'reports/source-agreement.json'
const sourceAgreement = existsSync(sourceAgreementPath) ? JSON.parse(readFileSync(sourceAgreementPath)) : null
if(sourceAgreement) validateSourceAgreement(sourceAgreement, report)
let commonmark
if (existsSync(commonmarkPath)) {
  commonmark = JSON.parse(readFileSync(commonmarkPath))
  assert.equal(commonmark.schemaVersion, 1)
  assert.equal(commonmark.kind, 'commonmark-spec')
  assert.equal(commonmark.spec?.sha256, hash('tests/commonmark-spec/spec.json'), 'CommonMark spec changed after this report was measured')
  assert.equal(commonmark.engineConfigSha256, hash('resources/engines.json'), 'Engine pins changed after the CommonMark measurement')
  assert.equal(commonmark.declaredSha256, hash('tests/commonmark-spec/declared.json'), 'Declarations changed after the CommonMark measurement')
  const spec = JSON.parse(readFileSync('tests/commonmark-spec/spec.json'))
  const differences = validateDeclarations(readFileSync('tests/commonmark-spec/declared.json'), spec)
  assert.equal(commonmark.spec.examples, spec.length, 'Incomplete CommonMark spec measurement')
  validateHtmlSuite(commonmark, {label:'CommonMark',examples:spec,differences,sourceKey:'markdown'})
}
let djot
if (existsSync(djotPath)) {
  djot = JSON.parse(readFileSync(djotPath))
  const {examples,excluded} = validateDjotTests('tests/djot-tests')
  const {differences,declaredSha256} = loadDjotDeclarations(examples, 'tests/djot-tests')
  assert.equal(djot.schemaVersion, 1)
  assert.equal(djot.kind, 'djot-tests')
  assert.deepEqual(djot.suite, {name:'djot.js',commit:djotCommit,sha256:djotSha256,examples:examples.length,excluded}, 'Djot suite changed after this report was measured')
  assert.equal(djot.engineConfigSha256, hash('resources/engines.json'), 'Engine pins changed after the Djot measurement')
  assert.equal(djot.declaredSha256, declaredSha256, 'Declarations changed after the Djot measurement')
  validateHtmlSuite(djot, {label:'Djot',examples,differences,sourceKey:'source'})
}
let roundtrip, rowSource
if (existsSync(roundtripPath)) {
  // Loaded only with a report: the module pulls in every converter it measures.
  const module = await import('./compat/roundtrip.mjs')
  roundtrip = module.validateRoundtripReport(JSON.parse(readFileSync(roundtripPath))); rowSource = module.rowSource
}
const path02 = 'reports/compat-0.2.json'
const report02 = existsSync(path02) ? JSON.parse(readFileSync(path02)) : null
if (report02) validateReport02(report02)
const tools = JSON.parse(readFileSync('site/tools.json'))
assert.ok([...report.selected, ...report.notMeasured].every(t => tools.some(tool => tool.id === t)))
mkdirSync('dist', { recursive: true })
cpSync('site', 'dist', { recursive: true })
cpSync(new URL('../../site/shared/evidence-tools.js', import.meta.url), 'dist/evidence-tools.js')
assert.ok(readFileSync('site/index.html','utf8').includes('src="app.js"'),'Application script reference missing')
assert.ok(readFileSync('site/index.html','utf8').includes('href="style.css"'),'Stylesheet reference missing')
const html=readFileSync('site/index.html','utf8').replace('src="app.js"',`src="app.js?v=${hash('site/app.js').slice(0,12)}"`).replace('href="style.css"',`href="style.css?v=${hash('site/style.css').slice(0,12)}"`)
writeFileSync('dist/index.html',html)
writeFileSync('dist/report.json', JSON.stringify(report, null, 2) + '\n')
const splitRows = (name, data) => {
  mkdirSync(`dist/evidence/${name}`, {recursive:true})
  return { ...data, rows: data.rows.map((row, index) => {
    const bytes = JSON.stringify(row), digest = createHash('sha256').update(bytes).digest('hex').slice(0,16)
    const evidenceUrl = `evidence/${name}/${index}-${digest}.json`
    writeFileSync(`dist/${evidenceUrl}`, bytes)
    const { evidence, errorDetails, markdown, source, expectedHtml, carve, carveHtml, comparison, nativeHtml, nativeComparison, results, differences, returned, ...summary } = row
    return { ...summary, evidenceUrl, ...(nativeComparison ? {nativeStatus:nativeComparison.status,nativeReferenceAgreement:nativeComparison.referenceAgreement} : {}), ...(results ? {results:Object.fromEntries(Object.entries(results).map(([engine,{ast,html,...result}])=>[engine,result]))} : {}), ...(evidence?.scope ? {scope:evidence.scope} : {}) }
  }) }
}
rmSync('dist/evidence', {recursive:true,force:true})
writeFileSync('dist/matrix.json', JSON.stringify(splitRows('adapter', report)))
for (const [name, data] of [['commonmark', commonmark], ['djot', djot], ['source-agreement',sourceAgreement]]) {
  if (data) writeFileSync(`dist/${name}-summary.json`, JSON.stringify(splitRows(name, data)))
  else rmSync(`dist/${name}-summary.json`, {force:true})
}

if (roundtrip) {
  const language = Object.fromEntries(roundtrip.chains.map(chain => [chain.id, chain.language]))
  const { rows, ...rest } = splitRows('roundtrip', {...roundtrip, rows: roundtrip.rows.map(row => ({...row, source: rowSource(language[row.chain], row)}))})
  writeFileSync('dist/roundtrip-summary.json', JSON.stringify({...rest, rows}))
  writeFileSync('dist/roundtrip.json', JSON.stringify(roundtrip, null, 2) + '\n')
} else for (const file of ['roundtrip-summary.json', 'roundtrip.json']) rmSync(`dist/${file}`, {force:true})
if (commonmark) writeFileSync('dist/commonmark.json', JSON.stringify(commonmark, null, 2) + '\n')
else rmSync('dist/commonmark.json', { force:true })
if (djot) writeFileSync('dist/djot.json', JSON.stringify(djot, null, 2) + '\n')
else rmSync('dist/djot.json', { force:true })
writeFileSync('dist/manifest.json', JSON.stringify({ generatedAt: report.generatedAt, runUrl: process.env.GITHUB_RUN_ID ? `https://github.com/${process.env.GITHUB_REPOSITORY}/actions/runs/${process.env.GITHUB_RUN_ID}` : null, tools }, null, 2) + '\n')
if(sourceAgreement) writeFileSync('dist/source-agreement.json',JSON.stringify(sourceAgreement))
else rmSync('dist/source-agreement.json',{force:true})
const files02 = { 'compat-0.2.json': path02, 'ast-schema-0.2.json': 'resources/ast-schema-0.2.json', 'cases-0.2.json': 'tests/external-compat/cases-0.2.json' }
if (report02) writeFileSync('dist/0.2-summary.json', JSON.stringify(summary02(report02)))
else rmSync('dist/0.2-summary.json', { force: true })
for (const [file, source] of Object.entries(files02)) {
  if (report02) cpSync(source, `dist/${file}`)
  else rmSync(`dist/${file}`, { force: true })
}
cpSync('resources/engines.json','dist/engines.json')
cpSync('resources/ast-schema.json', 'dist/ast-schema.json')
cpSync('tests/external-compat/cases.json', 'dist/cases.json')
cpSync('tests/external-compat/losses.json', 'dist/losses.json')
console.log(`Built site from ${report.rows.length} measured cases (${report.failed} failures).`)
console.log(report02 ? `Included the Carve 0.2 report (${report02.rows.length} comparisons).` : `Carve 0.2 report absent at ${path02}; built without it.`)
console.log(commonmark ? `Included CommonMark report from ${commonmarkPath} (${commonmark.rows.length} examples across engines).` : `CommonMark report absent at ${commonmarkPath}; built without it.`)
console.log(djot ? `Included Djot report from ${djotPath} (${djot.rows.length} examples across engines).` : `Djot report absent at ${djotPath}; built without it.`)
console.log(roundtrip ? `Included roundtrip report from ${roundtripPath} (${roundtrip.chains.length} chains, ${roundtrip.rows.length} rows).` : `Roundtrip report absent at ${roundtripPath}; built without it.`)
