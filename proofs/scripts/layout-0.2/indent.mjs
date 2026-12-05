import assert from 'node:assert/strict'
import { labels, once } from './generated.mjs'

// Marker lines, the marker column of the innermost item and its content column.
const chains = [['- a', 0, 2], ['10. a', 0, 4], ['- [ ] a', 0, 2], [' - a', 1, 3], ['- a\n  - b', 2, 4], ['- a\n  1. b', 2, 5]]
const range = (from, to) => Array.from({ length: to - from + 1 }, (_, i) => from + i)

function observedIndent(head, fence, opener, column) {
  const pad = ' '.repeat(opener), source = `${head}\n\n${pad}${fence}\n${' '.repeat(column)}x1\n${pad}${fence}\n`, found = {}
  labels(source, ctx => ctx, null, (i, node) => {
    assert.ok(['code_block', 'comment'].includes(node.type), `${JSON.stringify(source)}: the body is ${node.type}`)
    once(found, i, node.value.match(/^ */)[0].length, source)
  })
  assert.ok(1 in found, `${JSON.stringify(source)}: no body`)
  return { source, indent: found[1] }
}

export const indent = {
  file: 'Indent02.v',
  predict: 'fun c : nat * nat * nat => body_indent (fst (fst c)) (snd (fst c)) (snd c)',
  documents: () => chains.flatMap(([head, marker, content]) => ['```', '%%%'].flatMap(fence =>
    range(marker + 1, content + 3).flatMap(opener => range(marker + 1, content + 6).map(column => {
      const { source, indent } = observedIndent(head, fence, opener, column)
      return { source, input: `(${content}, ${opener}, ${column})`, expected: `${indent}` }
    })))),
}
