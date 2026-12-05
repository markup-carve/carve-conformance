import assert from 'node:assert/strict'
import { labels, once, randomBodies, sequences } from './generated.mjs'

// Marker text, its kind and whether it interrupts a paragraph past the item's marker (C2-B-015).
const markers = { '-': [0, true], '*': [1, true], '1.': [2, true], '7.': [2, false] }
const alphabet = [['blank'], ['blank3'], ['comment', 0], ['comment', 2],
  ...[0, 1, 2, 3].flatMap(c => ['text', 'row', ...Object.keys(markers)].map(kind => [kind, c])), ['text', 5], ['-', 5], ['7.', 5]]
const hasOwner = ([kind]) => !/^(?:blank|comment)/.test(kind)

export const sourceOf = body => body.map(([kind, column], i) => {
  if (kind === 'blank') return ''
  if (kind === 'blank3') return '\n\n'
  return ' '.repeat(column) + ({ text: `x${i}`, row: `| x${i} |`, comment: `%% x${i}` }[kind] ?? `${kind} x${i}`)
}).join('\n') + '\n'

const term = ([kind, column]) => kind === 'blank' ? 'Blank' : kind === 'blank3' ? 'Blank; Blank; Blank'
  : kind in markers ? `Marker ${column} ${markers[kind].join(' ')}`
    : `${{ text: 'Text', row: 'Interrupter', comment: 'Comment' }[kind]} ${column}`

// A marker line shows as the first text of an item: the first item of a list opens it, a later one continues it.
export function observedVerdicts(body, tree) {
  const source = sourceOf(body), found = {}
  const enter = (ctx, node, parent, index) => node.type === 'list_item'
    ? { depth: ctx.depth + 1, opener: { index, pending: true } } : ctx
  labels(source, enter, { depth: 0, opener: { pending: false } }, (i, node, { depth, opener }) => {
    if (node.type === 'comment') return
    const role = !opener.pending ? 'Held' : opener.index === 0 ? 'Opens' : 'Continues'
    opener.pending = false
    once(found, i, `${role} ${depth}`, source)
  }, tree)
  return body.flatMap((line, i) => {
    assert.equal(i in found, hasOwner(line), `${JSON.stringify(source)}: line ${i} is ${i in found ? 'shown' : 'lost'}`)
    return line[0] === 'blank3' ? ['NoOwner', 'NoOwner', 'NoOwner'] : [found[i] ?? 'NoOwner']
  })
}

export const lists = {
  file: 'Lists02.v',
  predict: 'verdicts initial',
  documents: () => [...[1, 2].flatMap(length => sequences(alphabet, length)), ...randomBodies(alphabet, 9000, 3, 8)]
    .filter(body => hasOwner(body.at(-1)))
    .map(body => ({
      source: sourceOf(body),
      input: `[${body.map(term).join('; ')}]`,
      expected: `[${observedVerdicts(body).join('; ')}]`,
    })),
}
