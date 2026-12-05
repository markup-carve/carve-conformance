import { labels, once, randomBodies, sequences } from './generated.mjs'

// A line is { marks, kind, column, length }: the indent before each quote mark, then the content behind them.
const bullets = { '-': [0, true], '*': [1, true], '7.': [2, false] }
const line = (kind, marks, column = 0, length = 3) => ({ kind, marks, column, length })
const quoted = [[], [0], [2]]
const alphabet = [
  ...quoted.map(marks => line('blank', marks)),
  ...['text', 'row', 'comment', '-', '*', '7.', ':::', '```', '%%%'].flatMap(kind => quoted.flatMap(marks => [0, 2].map(c => line(kind, marks, c)))),
  ...['term', 'description', 'footnote'].flatMap(kind => [[], [0]].flatMap(marks => [0, 2].map(c => line(kind, marks, c)))),
  ...[':::', '```', '%%%'].flatMap(kind => [0, 2].map(c => line(kind, [], c, 4))),
  line('text', [], 1), line('-', [], 1), line('-', [], 4), line('description', [], 1), line('text', [0, 0]),
]
const isFence = kind => kind === ':::' || kind === '```' || kind === '%%%'
const ends = { text: i => `x${i}`, row: i => `| x${i} |`, comment: i => `%% x${i}`, term: i => `:: x${i}`,
  description: i => `: x${i}`, footnote: i => `[^${i}]: x${i}` }

export const sourceOf = body => body.map(({ kind, marks, column, length }, i) => {
  const content = kind === 'blank' ? '' : ' '.repeat(column) + (isFence(kind) ? kind[0].repeat(length) : ends[kind]?.(i) ?? `${kind} x${i}`)
  return (marks.map(m => ' '.repeat(m) + '> ').join('') + content).trimEnd()
}).join('\n') + '\n'

const names = { text: 'Text', row: 'Row', comment: 'Comment', term: 'TermMark', description: 'DescriptionMark',
  footnote: 'FootnoteMark', ':::': 'Colons', '```': 'Backticks', '%%%': 'Percents' }
const term = ({ kind, marks, column, length }) => `Line [${marks.join('; ')}] ` + (kind === 'blank' ? 'Blank'
  : kind in bullets ? `(Marker ${column} ${bullets[kind].join(' ')})`
    : `(${names[kind]} ${column}${isFence(kind) ? ` ${length}` : ''})`)

const opened = node => node.pos.startLine
const containers = {
  list_item: (node, parent) => `InItem ${opened(parent)} ${opened(node)}`,
  definition_description: (node, parent) => `InDescription ${opened(parent)} ${opened(node)}`,
  definition_term: (node, parent) => `InTerm ${opened(parent)} ${opened(node)}`,
  block_quote: node => `InQuote ${opened(node)}`,
  div: node => `InDiv ${opened(node)}`,
  footnote: node => `InFootnote ${opened(node)}`,
}
const bodies = { code_block: 'InCode', comment: 'InComment' }

// The containers that hold each line's text in the carve-js tree, with the line that opened them.
export function observedPlaces(body, tree) {
  const source = sourceOf(body), found = {}
  labels(source, (ctx, node, parent) => node.type in containers ? [...ctx, containers[node.type](node, parent)] : ctx, [], (i, node, ctx) => {
    if (node.type === 'comment' && node.form !== 'block') return
    // A comment line inside a code span of the paragraph shows as its text.
    if (body[i].kind === 'comment' && !(node.type in bodies)) return
    once(found, i, `Some [${[...ctx, ...(node.type in bodies ? [bodies[node.type]] : [])].join('; ')}]`, source)
  }, tree)
  return body.map((_, i) => found[i] ?? 'None')
}

export const containersModel = {
  file: 'Containers02.v',
  predict: 'places initial 1',
  documents: () => [...[1, 2].flatMap(length => sequences(alphabet, length)), ...randomBodies(alphabet, 9000, 3, 8)]
    .map(body => ({
      source: sourceOf(body),
      input: `[${body.map(term).join('; ')}]`,
      expected: `[${observedPlaces(body).join('; ')}]`,
    })),
}
