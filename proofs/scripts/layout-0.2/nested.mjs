import assert from 'node:assert/strict'
import { labels, once, sequences } from './generated.mjs'

// Marker columns of the open items, outermost first.
const chains = [[0], [0, 2], [1, 3], [0, 1, 2], [0, 2, 5]]
const alphabet = ['Blank', 'Comment 0', ...[0, 1, 2, 3, 4, 5].flatMap(c => [`Text ${c}`, `Interrupter ${c}`])]
const owned = line => /^(?:Text|Interrupter)/.test(line)
const bodies = [1, 2, 3].flatMap(length => sequences(alphabet, length)).filter(body => owned(body.at(-1)))

export function sourceOf(chain, body) {
  const markers = chain.map((column, i) => `${' '.repeat(column)}- head${i}`)
  const lines = body.map((line, i) => {
    const [kind, column] = line.split(' ')
    if (kind === 'Blank') return ''
    return ' '.repeat(Number(column)) + { Text: `x${i}`, Interrupter: `| x${i} |`, Comment: `%% x${i}` }[kind]
  })
  return [...markers, ...lines].join('\n') + '\n'
}

// How many list items hold each line in the carve-js tree; null for blank and comment-only lines.
export function observedDepths(chain, body, tree) {
  const source = sourceOf(chain, body), found = {}
  labels(source, (depth, node) => depth + (node.type === 'list_item' ? 1 : 0), 0,
    (i, node, depth) => { if (node.type !== 'comment') once(found, i, depth, source) }, tree)
  return body.map((line, i) => {
    assert.equal(i in found, owned(line), `${JSON.stringify(source)}: line ${i} is ${i in found ? 'shown' : 'lost'}`)
    return found[i] ?? null
  })
}

export const nested = {
  file: 'Nested02.v',
  predict: 'fun c : list nat * list line => depths (State (fst c) true) (snd c)',
  documents: () => chains.flatMap(chain => bodies.map(body => ({
    source: sourceOf(chain, body),
    input: `([${chain.toReversed().join('; ')}], [${body.join('; ')}])`,
    expected: `[${observedDepths(chain, body).map(d => d === null ? 'None' : `Some ${d}`).join('; ')}]`,
  }))),
}
