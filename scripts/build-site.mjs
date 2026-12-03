// Assembles the published site: the landing page at the root, the proofs
// evidence explorer under proofs/ and the compatibility report under compat/.
// Run each lane's own site build first (see the root package.json).
import { readFileSync, writeFileSync, mkdirSync, cpSync, rmSync, existsSync } from 'node:fs'
import { execFileSync } from 'node:child_process'

const root = new URL('../', import.meta.url)
const path = p => new URL(p, root).pathname
const json = p => JSON.parse(readFileSync(path(p), 'utf8'))

for (const dir of ['proofs/_site', 'compat/dist']) {
  if (!existsSync(path(dir))) throw new Error(`${dir} is missing: build that lane's site first`)
}

rmSync(path('_site'), { recursive: true, force: true })
mkdirSync(path('_site/data'), { recursive: true })
cpSync(path('site'), path('_site'), { recursive: true })
cpSync(path('proofs/_site'), path('_site/proofs'), { recursive: true })
cpSync(path('compat/dist'), path('_site/compat'), { recursive: true })
writeFileSync(path('_site/.nojekyll'), '')

// The shared bar goes on top of each lane's own page; lane.css aligns both lanes to one frame.
const pages = [['proofs', 'index.html'], ['compat', 'index.html'], ['compat', '0.2.html']]
const bar = current => `<div class="cc-bar" role="navigation" aria-label="Carve conformance">` +
  `<a class="cc-home" href="../">carve <span>conformance</span></a>` +
  `<a href="../proofs/"${current === 'proofs' ? ' aria-current="page"' : ''}>Proofs</a>` +
  `<a href="../compat/"${current === 'compat' ? ' aria-current="page"' : ''}>Compatibility</a>` +
  `<a class="cc-repo" href="https://github.com/markup-carve/carve-conformance">GitHub</a></div>`
for (const [lane, page] of pages) {
  const file = path(`_site/${lane}/${page}`)
  let html = readFileSync(file, 'utf8')
  if (!/<body[^>]*>/.test(html)) throw new Error(`${lane}/${page} has no <body>`)
  html = html.replace('</head>', '<link rel="stylesheet" href="../shared/lane.css"></head>')
  html = html.replace(/<body([^>]*)>/, (m, attrs) => `<body${attrs} data-cc-lane="${lane}">${bar(lane)}`)
  writeFileSync(file, html)
}

const evidence = json('proofs/_site/data/evidence.json')
const ownership = evidence.reports['ownership-current-results']
const report = json('compat/dist/report.json')
const commonmark = existsSync(path('compat/dist/commonmark.json')) ? json('compat/dist/commonmark.json') : null
const djot = existsSync(path('compat/dist/djot.json')) ? json('compat/dist/djot.json') : null
const theoremCount = model => [...evidence.theorems, ...evidence.stackTheorems].filter(t => t.model === model).length

// Contrast pairs for the landing page: one column of indentation moves a line
// to a different owner. Each note is checked against the spec output, so a
// changed result fails the build instead of leaving a wrong caption.
const curated = [
  ['list/blank/1/text', '<p>tail</p>', 'One column of indentation is not enough: after the blank line, tail leaves the list.'],
  ['list/blank/2/text', '<p>tail</p>\n  </li>', 'Two columns reach the item content, so tail stays inside the list item.'],
  ['list-list/blank/2/text', '</ul>\n    <p>tail</p>', 'In a nested list, two columns only reach the outer item.'],
  ['list-list/blank/4/text', '<p>tail</p>\n      </li>', 'Four columns reach the inner item, so tail moves one level deeper.'],
  ['quote-list/blank/2/text', '<p>tail</p>\n    </li>', 'Inside a quote, columns are counted after the quote marker.'],
  ['list/comment/end', '<li>a</li>', 'An indented comment belongs to the item and renders nothing.'],
]
const rowsById = new Map(ownership.rows.map(r => [r.id, r]))
const specimens = curated.map(([id, expect, note]) => {
  const r = rowsById.get(id)
  if (!r) throw new Error(`Specimen ${id} is not in the ownership suite`)
  if (!r.outputs.spec.includes(expect)) throw new Error(`Specimen ${id} no longer renders ${JSON.stringify(expect)}: update its note`)
  return { id, note, source: r.source, html: r.outputs.spec.trim(), readers: r.groups.find(g => g.includes('spec')) }
})

const suiteTotals = suite => suite && Object.fromEntries(Object.entries(suite.totals).map(([engine, t]) => [engine, { match: t.match, mismatch: t.mismatch, declared: t.declared, notComparable:t.notComparable, failed: t.failed, unassessed:t.honesty?.unassessed ?? null, unverifiedLoss:t.honesty?.['unverified-loss'] ?? null, silentLoss: t.honesty?.['silent-loss'] ?? null }]))

// Show separate importer rows when their measured totals differ.
const importRows = (label, detail, suite) => {
  const values = Object.entries(suite.totals), keys = ['match','mismatch','declared','notComparable','failed'];
  const shared = values.every(([,t])=>keys.every(key=>t[key] === values[0][1][key]));
  const selected = shared ? [values[0]] : values;
  return selected.map(([engine,t])=>({ label:shared ? label : `${label} (${engine})`, detail:shared ? `${detail}, measured engines: ${values.map(([id])=>id).join(', ')}` : detail, kept:t.match,declared:t.declared,differs:t.mismatch+t.failed,outOfScope:t.notComparable }));
}
const imports = []
if (commonmark) {
  imports.push(...importRows('CommonMark into Carve', `${commonmark.spec.examples} spec examples`, commonmark))
  const pandoc = commonmark.baselines?.['pandoc-djot']?.totals
  if (pandoc) imports.push({ label: 'Pandoc: CommonMark into Djot', detail: `${commonmark.spec.examples} spec examples, for reference`, reference: true, kept: pandoc.match, declared: null, differs: pandoc.mismatch + pandoc.failed, outOfScope: pandoc.notComparable })
}
if (djot) imports.push(...importRows('Djot into Carve', `${djot.suite.examples} djot.js test examples`, djot))

const summary = {
  builtAt: new Date().toISOString(),
  revision: execFileSync('git', ['rev-parse', 'HEAD'], { cwd: path(''), encoding: 'utf8' }).trim(),
  proofs: {
    ownershipCases: ownership.rows.length,
    disagreements: ownership.rows.filter(r => r.groups.length > 1).length,
    disagreementsAfter: evidence.history.after, disagreementsBefore: evidence.history.before,
    theorems: { ownership: theoremCount('Ownership.v'), stack: theoremCount('StackSelection.v') },
    traces: evidence.layoutExamples.trace,
    contracts: evidence.reports['ownership-current-contracts'].rows.length,
    historicalCases:evidence.history.total,
  },
  compat: {
    generatedAt: report.generatedAt,
    targets: report.selected,
    engines: report.selectedEngines,
    passed: report.passed,
    failed: report.failed,
    supported: report.rows.filter(r => r.kind === 'supported').length,
    loss: report.rows.filter(r => r.kind === 'loss').length,
    commonmark: commonmark && { examples: commonmark.spec.examples, totals: suiteTotals(commonmark) },
    djot: djot && { examples: djot.suite.examples, totals: suiteTotals(djot) },
  },
  versus: { edits: evidence.comparisonSummary, imports },
  pins: [
    { reader: 'Spec', proofs: ownership.pins.spec?.commit, compat: null },
    { reader: 'JavaScript', proofs: ownership.pins.js?.commit, compat: report.engines.javascript?.revision },
    { reader: 'PHP', proofs: ownership.pins.php?.commit, compat: report.engines.php?.revision },
    { reader: 'Rust', proofs: ownership.pins.rs?.commit, compat: report.engines.rust?.revision },
  ],
  specimens,
}
writeFileSync(path('_site/data/summary.json'), JSON.stringify(summary, null, 2) + '\n')
console.log(`Assembled _site at ${summary.revision.slice(0, 7)}: ${specimens.length} specimens, ${summary.proofs.ownershipCases} ownership cases, ${summary.compat.passed + summary.compat.failed} compatibility comparisons`)
