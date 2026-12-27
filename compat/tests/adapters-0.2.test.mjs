import { test } from 'node:test'
import assert from 'node:assert/strict'
import { validateTree } from '../scripts/compat/check-0.2.mjs'
import { parseTree } from '../scripts/compat/engines-0.2.mjs'
import { exportForeign } from '../scripts/compat/exporters-0.2.mjs'
import { compareHtml02 } from '../scripts/compat/measurements-0.2.mjs'
import { readForeign } from '../scripts/compat/tools-0.2.mjs'
import { context, document, fromHast, parseHtml, semantics } from '../scripts/compat/trees-0.2.mjs'

const neighboringLists = [
  'one[^1]\n\n[^1]: first\\\n  second\n\n  - a\n\n  * b\n\n  - c\n',
  'one[^1]\n\n[^1]: first\\\n  second\n\n  1. a\n  2. b\n\n  1) c\n',
  'one\\\ntwo\n\n- a\n\n* b\n', '- a\n  - b\n\n  * c\n\n* d\n', '1. a\n\n1) b\n', 'a. x\n\ni) y\n', '- a\n\n1. b\n',
]
const losses = diagnostics => diagnostics.filter(d => ['dropped', 'degraded'].includes(d.fidelity))
const read = html => { const ast = fromHast(parseHtml(html)); validateTree(ast); return ast.children[0] }
const word = value => ({ type: 'text', value }), paragraph = value => ({ type: 'paragraph', children: [word(value)] })

test('0.2: block elements are direct children of list items, definitions and cells', () => {
  for (const [html, type] of [['<h2>T</h2>', 'heading'], ['<hr>', 'thematic_break'], ['<table><tr><td>i</td></tr></table>', 'table']]) {
    assert.deepEqual(read(`<ul><li>${html}</li></ul>`).children[0].children.map(n => n.type), [type])
    assert.deepEqual(read(`<dl><dt>t</dt><dd>lead ${html}</dd></dl>`).children[1].children.map(n => n.type), ['paragraph', type])
  }
  const cell = html => read(`<table><tr><td>${html}</td></tr></table>`).children[0].children[0].children[0].children
  assert.deepEqual(cell('lead<p>ok</p>'), [paragraph('lead'), paragraph('ok')])
  assert.deepEqual(cell('<p id="a">ok</p>'), [{ ...paragraph('ok'), attrs: { id: 'a' } }])
})

test('0.2: text beside the code of a preformatted block is reported', () => {
  const ctx = context('hast')
  fromHast(parseHtml('<pre>a<code>b</code> <b>c</b></pre>'), ctx)
  assert.deepEqual(losses(ctx.diagnostics).map(d => d.path), ['/children/0/children/0', '/children/0/children/3'])
})

test('0.2: nested table cells are read once per level', () => {
  let html = 'x', reads = 0
  for (let i = 0; i < 25; i++) html = `<table><tr><td>${html}<kbd>k</kbd><hr></td></tr></table>`
  const ctx = context('hast'), note = ctx.unsupported
  ctx.unsupported = (...args) => { reads++; return note(...args) }
  fromHast(parseHtml(html), ctx)
  assert.equal(reads, 25)
})

test('0.2: unsupported markup on the Carve side is never a match', () => {
  assert.equal(compareHtml02('<p>text</p>', '<p><kbd>text</kbd></p>').status, 'mismatch')
  const image = lead => `<ul><li>${lead}<img src="a" alt=""><p>next</p></li></ul>`
  assert.equal(compareHtml02(image(''), image('&nbsp;')).status, 'mismatch')
})

test('0.2: an empty Markdown fence is an empty code block', async () => {
  assert.equal((await readForeign('mdast', '```\n```\n')).ast.children[0].value, '')
  const { diagnostics } = exportForeign('mdast', parseTree('```\n\n```\n'))
  assert.deepEqual(losses(diagnostics).map(d => d.path), ['/children/0/value'])
})

test('0.2: exports read back as the same tree', async () => {
  for (const [tool, source] of [
    ['hast', '0. zero\n1. one\n'], ['hast', '- > quote\n'], ['hast', 'one\ntwo\n'],
    ['mdast', 'one\n1\\. x\n'], ['commonmark', 'one\n1\\. x\n'],
    ['djot', 'one[^1]\n\n[^1]: first\\\n  second\n'],
    ['djot', 'one[^1]\n\n[^1]: first\\\n  2 ~ ^test^ $x$ {a=b} 1. \\#\n'],
  ]) {
    const ast = parseTree(source), exported = exportForeign(tool, ast)
    assert.deepEqual(losses(exported.diagnostics), [], `${tool}: ${source}`)
    assert.deepEqual(semantics((await readForeign(tool, exported.source)).ast), semantics(ast), `${tool}: ${source}`)
  }
})

test('0.2: neighboring lists stay apart in Djot', async () => {
  for (const source of neighboringLists) {
    const ast = parseTree(source), exported = exportForeign('djot', ast)
    assert.deepEqual(losses(exported.diagnostics), [], source)
    assert.deepEqual(semantics((await readForeign('djot', exported.source)).ast), semantics(ast), source)
  }
})

test('0.2: soft wraps report attributes and separate the words of a fallback', () => {
  const wrap = attrs => ({ type: 'soft_break', ...attrs })
  const tree = document([{ type: 'paragraph', children: [word('a'), wrap({ attrs: { id: 'b' } }), word('c')] }])
  assert.deepEqual(losses(exportForeign('hast', tree).diagnostics).map(d => d.path), ['/children/0/children/1/attrs'])
  const marked = document([{ type: 'paragraph', children: [{ type: 'highlight', children: [word('a'), wrap(), word('b')] }] }])
  assert.equal(exportForeign('mdast', marked).source, 'a b\n')
})
