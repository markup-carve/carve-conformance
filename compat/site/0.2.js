const $ = s => document.querySelector(s)
const node = (tag, text, cls) => { const el = document.createElement(tag); if (text !== undefined) el.textContent = text; if (cls) el.className = cls; return el }
const names = { javascript: 'carve-js', php: 'carve-php', rust: 'carve-rs' }
const toolNames = { mdast: 'mdast', hast: 'hast', commonmark: 'commonmark.js', cmark: 'cmark', djot: 'djot.js', docutils: 'Docutils', asciidoctor: 'Asciidoctor.js', md4c: 'MD4C', pandoc: 'Pandoc' }
const clauseFiles = { A: 'ast', B: 'syntax-blocks', H: 'html', I: 'syntax-inline', M: 'import-html', N: 'includes', W: 'writer', X: 'extensions' }
let spec

function table(selector, caption, headers, rows) {
  const head = node('tr'), body = node('tbody'), thead = node('thead')
  for (const label of headers) { const th = node('th', label); th.scope = 'col'; head.append(th) }
  for (const [first, ...values] of rows) {
    const tr = node('tr'), th = node('th', first); th.scope = 'row'; tr.append(th)
    for (const value of values) tr.append(node('td', String(value)))
    body.append(tr)
  }
  thead.append(head)
  $(selector).replaceChildren(node('caption', caption, 'sr-only'), thead, body)
}

function clause(id) {
  const file = clauseFiles[id.split('-')[1]]
  if (!file) return node('code', id)
  const link = node('a', id)
  link.href = `${spec.repository}/blob/${spec.revision}/spec/0.2/${file}.md`
  return link
}

const shown = value => typeof value === 'string' ? value : JSON.stringify(value, null, 2)
function finding(title, panes) {
  const details = node('details'), grid = node('div', undefined, 'detail-panes')
  details.append(node('summary', title), grid)
  for (const [label, value] of panes) { const pane = node('div'); pane.append(node('h4', label), node('pre', shown(value))); grid.append(pane) }
  return details
}

function list(selector, title, items) {
  if (!items.length) return
  const section = node('div', undefined, 'findings')
  section.append(node('h3', title), ...items)
  $(selector).append(section)
}

// One entry per reason, with everything it covers.
function declared(entries, label) {
  const ul = node('ul', undefined, 'declared'), groups = new Map()
  for (const e of entries) groups.set(`${e.clause} ${e.reason}`, [...groups.get(`${e.clause} ${e.reason}`) ?? [], e])
  for (const group of groups.values()) { const li = node('li'); li.append(clause(group[0].clause), ` ${group[0].reason} `, node('b', group.map(label).join(', '))); ul.append(li) }
  return ul
}

function fill(data) {
  spec = data.spec
  const { passed, declared: differs, pending, failed } = data.totals
  $('#status').textContent = `${passed} comparisons passed, ${differs} differ as a clause says, ${failed} failed${pending ? `, ${pending} pending` : ''}`
  $('#measured-at').textContent = `${new Date(data.generatedAt).toISOString().slice(0, 16).replace('T', ' ')} UTC`
  $('#measured-at').dateTime = data.generatedAt
  for (const [label, revision, repository] of [['Spec', data.spec.revision, data.spec.repository], ...Object.entries(data.engines).map(([id, e]) => [names[id], e.revision, `https://github.com/markup-carve/${names[id]}`])]) {
    const dd = node('dd'), link = node('a', revision.slice(0, 8)); link.href = `${repository}/commit/${revision}`; dd.append(link)
    $('#pins').append(node('dt', label), dd)
  }

  table('#readers-table', 'Comparisons per foreign reader', ['Reader', 'Cases passed', 'Declared', 'Failed', 'Losses reported', 'Losses failed', 'Kept since 0.1'], data.tools.map(t => [toolNames[t.tool] ?? t.tool, t.supported.passed ?? 0, t.supported.declared ?? 0, t.supported.failed ?? 0, t.losses.passed ?? 0, t.losses.failed ?? 0, `${t.retired.passed ?? 0}/${(t.retired.passed ?? 0) + (t.retired.failed ?? 0)}`]))
  const declaredRows = data.notable.filter(r => r.status === 'declared')
  if (declaredRows.length) list('#notable', 'Declared differences', [declared(declaredRows.map(r => ({ ...r, ...r.declared })), r => `${toolNames[r.tool]}: ${r.case}`)])
  list('#notable', 'Failed comparisons', data.notable.filter(r => r.status === 'failed').map(r => node('p', r.error, 'status-bad')))

  if (data.agreement) {
    const calls = { parse: 'Parse', decodeTree: 'Read tree', write: 'Write source', render: 'Render HTML' }
    table('#engines-table', 'Agreement with carve-js per call', ['Engine', ...Object.values(calls)], Object.entries(data.agreement.engines).map(([id, e]) => [names[id], ...Object.keys(calls).map(c => `${e.byCall[c].agrees}/${e.byCall[c].agrees + e.byCall[c].differs}`)]))
    list('#engine-differences', 'Differences', Object.entries(data.agreement.engines).flatMap(([id, e]) => e.differences.map(d => finding(`${names[id]}, ${calls[d.call].toLowerCase()}: ${d.cases.join(', ')}`, [['Input', d.input], ['carve-js', d.javascript], [names[id], d.engine]]))))
  }

  const outcomes = { ok: 'Kept', reported: 'Loss reported', 'silent-loss': 'Silent loss', 'false-loss': 'False loss', refused: 'Refused' }
  table('#imports-table', 'Import outcomes per engine and format', ['Engine and format', ...Object.values(outcomes)], Object.entries(data.importers).flatMap(([id, i]) => Object.entries(i.byFormat).map(([format, counts]) => [`${names[id]}, ${format}`, ...Object.keys(outcomes).map(o => counts[o])])))
  list('#import-findings', 'Reports that contradict the result', Object.entries(data.importers).flatMap(([id, i]) => i.contradictions.map(c => finding(`${names[id]}, ${c.from}: ${c.outcome} in ${c.tool}/${c.case}`, [['Input', c.input], ['Carve source', c.source], ['Report', c.report]]))))
  list('#import-findings', 'Refused imports', Object.entries(data.importers).flatMap(([id, i]) => i.refused.map(c => finding(`${names[id]}, ${c.from}: ${c.tool}/${c.case}`, [['Input', c.input], ['Message', c.error]]))))

  const suites = [['CommonMark', data.commonmark], ['djot.js', data.djot]].filter(([, s]) => s)
  table('#suites-table', 'Suite examples per engine', ['Suite and engine', 'Match', 'Declared', 'Mismatch', 'Not comparable', 'Failed'], suites.flatMap(([label, s]) => Object.entries(s.totals).map(([id, t]) => [`${label}, ${names[id]}`, t.match, t.declared, t.mismatch, t.notComparable, t.failed])))
  for (const [label, s] of suites) {
    if (s.declarations.length) list('#suite-findings', `${label}: declared examples`, [declared(s.declarations, d => d.example)])
    const output = o => o.error ? shown(o.error) : typeof o === 'string' ? o : `${o.carve}\n${shown(o.html)}`
    list('#suite-findings', `${label}: examples that do not match the suite`, s.mismatches.map(d => finding(`Example ${d.example}, ${d.section}`, [['Input', d.input], ['Suite HTML', d.expectedHtml], ...Object.entries(d.native).map(([id, o]) => [`${names[id]}: ${o.status}`, output(o)])])))
    list('#suite-findings', `${label}: examples the engines handle differently`, s.disagreements.map(d => finding(`Example ${d.example}, ${d.section} (${d.stage})`, [['Input', d.input], ...Object.entries(d.outputs).map(([id, o]) => [`${names[id]}: ${d.status[id]}`, output(o)])])))
  }

  if (data.sourceAgreement) $('#source-agreement').textContent = `The engines agree on ${data.sourceAgreement.agree} of ${data.sourceAgreement.sources} generated sources. The table shows how many documents keep their meaning on the way through another format and back.`
  const chains = { html: 'HTML', 'html-carriers': 'HTML with carriers', markdown: 'Markdown', fmt: 'Canonical writer' }
  if (data.roundtrip) table('#roundtrip-table-02', 'Documents that keep their meaning', ['Through', ...Object.keys(data.engines).map(id => names[id])], Object.entries(chains).map(([mode, label]) => [label, ...Object.keys(data.engines).map(id => { const c = data.roundtrip.chains.find(x => x.engine === id && x.mode === mode); return c ? `${c.kept}/${c.measured}` : 'n/a' })]))
  $('#results').hidden = false
}

try {
  const response = await fetch('0.2-summary.json', { cache: 'no-store' })
  if (response.status === 404) $('#status').textContent = 'Carve 0.2 was not measured in this report.'
  else if (!response.ok) throw new Error(`HTTP ${response.status}`)
  else fill(await response.json())
} catch (error) {
  $('#status').textContent = 'Report unavailable'; $('#load-error').hidden = false
  $('#load-error').textContent = `The Carve 0.2 report could not be loaded: ${error.message}.`
}
