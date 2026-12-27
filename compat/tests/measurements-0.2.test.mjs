import assert from 'node:assert/strict'
import test from 'node:test'
import { spellings } from '../scripts/compat/check-0.2.mjs'
import { compareHtml02, declarations02, inventory02, measurementCalls, meaning02, positionSummary02, runHtmlSuite02, runRoundtrip02, runSourceAgreement02, sameHtml } from '../scripts/compat/measurements-0.2.mjs'
import { parseTree } from '../scripts/compat/engines-0.2.mjs'

// carve-js answers for every engine, except where a test replaces one engine's answer.
const fakeCalls = replace => (engine, requests) => measurementCalls('javascript', requests).map((answer, i) => replace?.(engine, requests[i], answer) ?? answer)

test('the 0.2 HTML comparison ignores renderer whitespace and generated hooks, not structure', () => {
  assert.equal(compareHtml02('<p>a <em>b</em></p>\n', '<p>a\n  <em>b</em></p>').status, 'match')
  assert.equal(compareHtml02('<ol start="2">\n<li>x</li>\n</ol>\n', '<ol start="2" data-delim=")">\n  <li>x</li>\n</ol>').status, 'match')
  assert.equal(compareHtml02('<p>a <em>b</em></p>\n', '<p>a <strong>b</strong></p>').status, 'mismatch')
})

test('engines are compared on every attribute they write', () => {
  assert.equal(sameHtml('<p>a</p>', '<p>a</p>\n'), true)
  assert.equal(sameHtml('<ol data-delim=")"><li>x</li></ol>', '<ol><li>x</li></ol>'), false)
})

test('a difference inside a section, a footnote or an unsupported element is a difference between engines', () => {
  const html = source => measurementCalls('javascript', [{ call: 'renderSource', source }])[0].ok
  assert.equal(sameHtml(html('# A\n\n[x](/a)\n'), html('# A\n\n[x](/b)\n')), false)
  assert.equal(sameHtml(html('# A\n\n![](x)\n'), html('# A\n')), false)
  assert.equal(sameHtml(html('a[^1]\n\n[^1]: *b*\n'), html('a[^1]\n\n[^1]: b\n')), false)
  assert.equal(sameHtml('<s>a</s>', '<del>a</del>'), false)
  assert.equal(sameHtml('<template><p>a</p></template>', '<template><p>b</p></template>'), false)
})

test('whitespace is no difference between engines only where HTML does not render it', () => {
  assert.equal(sameHtml('<section id="A">\n  <h1>A</h1>\n  <p>a\n  <em>b</em></p>\n</section>\n', '<section id="A"><h1>A</h1><p>a <em>b</em></p></section>'), true)
  assert.equal(sameHtml('<ul>\n  <li>a\n    <ul>\n      <li>b</li>\n    </ul>\n  </li>\n</ul>', '<ul><li>a<ul><li>b</li></ul></li></ul>'), true)
  assert.equal(sameHtml('<p>a<br>\nb</p>', '<p>a<br>b</p>'), true)
  assert.equal(sameHtml('<p><em>a</em> <em>b</em></p>', '<p><em>a</em><em>b</em></p>'), false)
  assert.equal(sameHtml('<p><em>\na</em> b<strong> c\n</strong></p>', '<p><em>a</em> b<strong> c</strong></p>'), true)
  assert.equal(sameHtml('<p>a <em> b</em></p>', '<p>a <em>b</em></p>'), true)
  assert.equal(sameHtml('<p>a<em> b</em></p>', '<p>a<em>b</em></p>'), false)
  assert.equal(sameHtml('<p>a <template>x</template>b</p>', '<p>a<template>x</template>b</p>'), false)
  assert.equal(sameHtml('<p>a<button>x </button> b</p>', '<p>a<button>x </button>b</p>'), false)
  assert.equal(sameHtml('<p>a <button> x</button></p>', '<p>a <button>x</button></p>'), true)
  assert.equal(sameHtml('<p>a<span hidden>x </span> b</p>', '<p>a<span hidden>x </span>b</p>'), false)
  assert.equal(sameHtml('<p>a <span hidden>x</span> b</p>', '<p>a <span hidden>x</span>b</p>'), true)
  assert.equal(sameHtml('a<object> x</object>b', 'a<object>x</object>b'), false)
  assert.equal(sameHtml('a<object data="i.svg">x </object> b', 'a<object data="i.svg">x </object>b'), false)
  assert.equal(sameHtml('a<span hidden="false">x </span> b', 'a<span hidden="false">x </span>b'), false)
  assert.equal(sameHtml('<p>a <audio>x </audio> b</p>', '<p>a <audio>x </audio>b</p>'), true)
  assert.equal(sameHtml('<p>a <audio controls>x </audio> b</p>', '<p>a <audio controls>x </audio>b</p>'), false)
  assert.equal(sameHtml('a<div hidden="until-found">x</div> b', 'a<div hidden="until-found">x</div>b'), true)
  assert.equal(sameHtml('<p><img src="i"> a</p>', '<p><img src="i">a</p>'), false)
  assert.equal(sameHtml('<p><code>a</code> </p><p>b</p>', '<p><code>a</code></p><p>b</p>'), true)
  assert.equal(sameHtml('<pre><code>a\n  b</code></pre>', '<pre><code>a\nb</code></pre>'), false)
  assert.equal(sameHtml('<p><code>a  b</code></p>', '<p><code>a b</code></p>'), false)
})

test('an HTML suite imports with carve-js and lists an engine disagreement with the input and all three renders', () => {
  const examples = [{ example: 1, section: 'S', markdown: 'A *b*\n', html: '<p>A <em>b</em></p>\n' }, { example: 2, section: 'S', markdown: 'C\n', html: '<p>C</p>\n' }]
  const call = fakeCalls((engine, request) => engine === 'rust' && request.call === 'renderSource' && request.source.startsWith('C') ? { ok: '<p>D</p>' } : undefined)
  const seen = []
  const result = runHtmlSuite02({ kind: 'commonmark-spec', examples, from: 'markdown', sourceKey: 'markdown', call: (engine, requests) => { seen.push([engine, requests.map(r => r.call)]); return call(engine, requests) } })
  assert.deepEqual(seen.map(([engine, calls]) => [engine, calls[0]]), [['javascript', 'import'], ['javascript', 'renderSource'], ['php', 'renderSource'], ['rust', 'renderSource'], ['php', 'import'], ['rust', 'import'], ['php', 'renderSource'], ['rust', 'renderSource']])
  assert.deepEqual(result.totals.javascript, { match: 2, mismatch: 0, declared: 0, notComparable: 0, failed: 0 })
  assert.deepEqual(result.totals.rust, { match: 1, mismatch: 1, declared: 0, notComparable: 0, failed: 0 })
  assert.deepEqual(result.honesty, { ok: 2, reported: 0, 'silent-loss': 0, 'false-loss': 0 })
  // The fake rust renders its own import of C the same way, so the import stage differs too.
  assert.deepEqual(result.disagreements.map(d => [d.example, d.stage]), [[2, 'render'], [2, 'import']])
  const [d, own] = result.disagreements
  assert.deepEqual([d.input, d.carve, d.outputs.rust, d.status.rust], ['C\n', 'C\n', '<p>D</p>', 'mismatch'])
  assert.deepEqual(Object.keys(d.outputs), ['javascript', 'php', 'rust'])
  assert.deepEqual(own.outputs.rust, { carve: 'C\n', html: '<p>D</p>' })
  assert.deepEqual(result.nativeTotals.php, { match: 2, mismatch: 0, declared: 0, notComparable: 0, failed: 0 })
})

test('an engine that cannot render is a failed row and a disagreement', () => {
  const examples = [{ example: 1, section: 'S', markdown: 'A\n', html: '<p>A</p>\n' }]
  const result = runHtmlSuite02({ kind: 'k', examples, from: 'markdown', sourceKey: 'markdown', call: fakeCalls((engine, request) => engine === 'php' && request.call === 'renderSource' ? { error: 'E: no' } : undefined) })
  assert.equal(result.rows[0].results.php.status, 'failed')
  assert.deepEqual(result.disagreements[0].outputs.php, { error: 'E: no' })
})

test('a refused import format is counted per message, not listed per example', () => {
  const examples = [1, 2].map(n => ({ example: n, section: 'S', source: `x${n}\n`, html: `<p>x${n}</p>\n` }))
  const result = runHtmlSuite02({ kind: 'djot-tests', examples, from: 'djot', sourceKey: 'source', call: fakeCalls((engine, request) => engine === 'php' && request.call === 'import' ? { error: 'ImportInputError: no djot' } : undefined) })
  assert.deepEqual(result.refused, { php: { 'ImportInputError: no djot': 2 } })
  assert.equal(result.nativeTotals.php.failed, 2)
  assert.equal(result.totals.php.match, 2)
  assert.deepEqual(result.disagreements, [])
})

test('0.2 positions count UTF-8 bytes', () => {
  const source = '🙂 é a\n'
  const summary = positionSummary02(parseTree(source), source)
  assert.deepEqual([summary.invalid, summary.sourceBytes, summary.sourceByteLengthMatches], [[], 10, true])
})

test('source agreement records a semantic difference with every engine output', () => {
  const call = fakeCalls((engine, request, answer) => engine === 'php' && request.call === 'parse' && request.source.startsWith('﻿a') ? { ok: parseTree('b\n') } : answer)
  const result = runSourceAgreement02({ call })
  const row = result.rows.find(r => r.id === 'normalization/bom')
  assert.equal(row.semanticAgreement, false)
  assert.ok(result.disagreements.some(d => d.id === 'normalization/bom' && d.outputs.php.tree && d.outputs.rust.tree))
  assert.equal(result.rows.filter(r => !r.semanticAgreement).length, 1)
})

test('the 0.2 spelling inventory reads the tree and source slices', () => {
  assert.deepEqual(inventory02('* a\n\n1) b\n'), [{ distinction: 'bullet', spelling: '*' }, { distinction: 'ordered-delimiter', spelling: ')' }])
  assert.deepEqual(inventory02('See [x][].\n\n[x]: /u\n').map(e => e.spelling), ['collapsed'])
  assert.deepEqual(inventory02('{widths="30,50"}\n| a | b |\n| 1 | 2 |\n'), [{ distinction: 'table-widths', spelling: '0.3,0.5' }])
  assert.deepEqual(inventory02('{widths="30"}\n| a | b |\n| 1 | 2 |\n').map(e => e.spelling), ['0.3,'])
  // A row of dashes is a body row in 0.2 and spells no width.
  assert.deepEqual(inventory02('| a | b |\n|---|-----|\n| 1 | 2 |\n').map(e => e.spelling), ['none'])
  assert.deepEqual(inventory02('```js [Example]\nlet x = 1\n```\n'), [{ distinction: 'code-fence', spelling: 'backtick' }, { distinction: 'code-label', spelling: 'Example' }])
  assert.deepEqual(meaning02('See <https://e.x/>.\n'), meaning02('See [https://e.x/](https://e.x/).\n'))
  assert.notDeepEqual(meaning02('<https://e.x/>{.f}\n'), meaning02('<https://e.x/>\n'))
  assert.deepEqual(meaning02('<https://e.x/>{.f}\n'), meaning02('[https://e.x/](https://e.x/){.f}\n'))
  assert.deepEqual(meaning02('<a@e.x>\n'), meaning02('[a@e.x](mailto:a@e.x)\n'))
})

test('the roundtrip lists 0.2 readings without the spelling and a chain that differs across engines', () => {
  const call = fakeCalls((engine, request) => engine === 'rust' && request.call === 'format' ? { ok: 'Other.\n' } : undefined)
  const result = runRoundtrip02({ call })
  assert.deepEqual(result.chains.map(c => c.id), ['html', 'html-carriers', 'markdown', 'fmt'].flatMap(mode => ['javascript', 'php', 'rust'].map(engine => `${engine}-${mode}`)))
  for (const id of ['code-fence/tilde', 'table-widths/3,5', 'table-widths/6,3']) assert.ok(result.summary['javascript-fmt'].notApplicable.includes(id), id)
  for (const { id, distinction, spelling } of spellings.variants) {
    assert.equal(id, `${distinction}/${spelling}`)
    for (const [chain, summary] of Object.entries(result.summary)) assert.ok(!summary.notApplicable.includes(id), `${chain}: ${id}`)
  }
  // Markdown has no column widths, and every other chain returns them.
  const widths = mode => result.summary[`javascript-${mode}`].spelling['table-widths']
  for (const mode of ['fmt', 'html', 'html-carriers']) assert.deepEqual(widths(mode), { measured: 2, kept: 2, spellings: { '0.3,0.5': true, '0.3,': true } }, mode)
  assert.deepEqual(widths('markdown'), { measured: 2, kept: 0, spellings: { '0.3,0.5': false, '0.3,': false } })
  assert.equal(result.summary['javascript-fmt'].meaning.kept, result.summary['javascript-fmt'].meaning.measured)
  assert.equal(result.summary['rust-fmt'].meaning.kept, 0)
  const fmt = result.disagreements.filter(d => d.mode === 'fmt')
  assert.equal(fmt.length, result.summary['rust-fmt'].meaning.measured)
  assert.equal(fmt[0].outputs.rust, 'Other.\n')
  assert.equal(typeof fmt[0].input, 'string')
})

test('a declared difference is counted apart, and one that stops reproducing is stale', () => {
  const examples = [{ example: 1, section: 'S', markdown: 'A *b*\n', html: '<p>A <strong>b</strong></p>\n' }, { example: 2, section: 'S', markdown: 'C\n', html: '<p>C</p>\n' }]
  const declaration = { id: 'd', clause: 'C2-B-062', reason: 'test', examples: [{ example: 1, html: '<p>A <em>b</em></p>' }, { example: 2, html: '<p>C</p>' }] }
  const run = declared => runHtmlSuite02({ kind: 'k', examples, from: 'markdown', sourceKey: 'markdown', engines: ['javascript'], declared: declarations02('k', examples, { schemaVersion: 1, k: [declared] }) })
  const result = run(declaration)
  assert.deepEqual(result.rows.map(r => r.results.javascript.status), ['declared', 'match'])
  assert.deepEqual([result.stale, result.declarations.map(d => d.example), result.totals.javascript.declared], [[2], [1, 2], 1])
  // A render that is neither the suite's nor the declared one is a regression.
  const changed = run({ ...declaration, examples: [{ example: 1, html: '<p>A b</p>' }] })
  assert.deepEqual([changed.rows[0].results.javascript.status, changed.stale], ['mismatch', [1]])
  assert.deepEqual(result.honesty, { ok: 1, reported: 0, 'silent-loss': 0, 'false-loss': 0 })
  assert.throws(() => declarations02('commonmark', [{ example: 1 }], { schemaVersion: 1, commonmark: [{ ...declaration, examples: [{ example: 9, html: '' }] }] }), /no example 9/)
  assert.throws(() => declarations02('commonmark', [{ example: 1 }], { schemaVersion: 1, commonmark: [{ ...declaration, examples: [{ example: 1, html: '' }], clause: 'P0-003' }] }), /cites its clause/)
})

test('a destination is compared as a URL, and raw HTML and the math role are no difference', () => {
  assert.equal(compareHtml02('<p><a href="/%C3%BC">a</a></p>', '<p><a href="/ü">a</a></p>').status, 'match')
  assert.equal(compareHtml02('<p><span class="math inline">\\(x\\)</span></p>', '<p><span class="math inline" role="math">\\(x\\)</span></p>').status, 'match')
  assert.equal(compareHtml02('<p><span class="math" role="math">x</span></p>', '<p><span class="math" role="math">x</span></p>').status, 'match')
  const examples = [{ example: 1, section: 'S', markdown: '<u>\n*x*\n</u>\n', html: '<u>\n*x*\n</u>\n' }]
  assert.equal(runHtmlSuite02({ kind: 'k', examples, from: 'markdown', sourceKey: 'markdown', engines: ['javascript'] }).rows[0].results.javascript.status, 'match')
})
