import assert from 'node:assert/strict'
import { parse } from 'carve-next2'

// Marker columns of the open items, outermost first.
export const chains = [[0], [0, 2], [1, 3], [0, 1, 2], [0, 2, 5]]
const alphabet = ['Blank', 'Comment 0', ...[0, 1, 2, 3, 4, 5].flatMap(c => [`Text ${c}`, `Interrupter ${c}`])]

const sequences = length => length === 0 ? [[]] : sequences(length - 1).flatMap(head => alphabet.map(l => [...head, l]))
export const bodies = [1, 2, 3].flatMap(sequences).filter(body => /^(?:Text|Interrupter)/.test(body.at(-1)))

export function sourceOf(chain, body) {
  const markers = chain.map((column, i) => `${' '.repeat(column)}- head${i}`)
  const lines = body.map((line, i) => {
    const [kind, column] = line.split(' ')
    if (kind === 'Blank') return ''
    return ' '.repeat(Number(column)) + { Text: `line${i}`, Interrupter: `| line${i} |`, Comment: `%% line${i}` }[kind]
  })
  return [...markers, ...lines].join('\n') + '\n'
}

// How many list items hold each line in the carve-js tree; null for blank and comment-only lines.
export function observedDepths(chain, body, tree = parse(sourceOf(chain, body))) {
  const found = body.map(() => [])
  const visit = (node, depth) => {
    if (node.type === 'comment') return
    if (node.type === 'text') for (const [, i] of node.value.matchAll(/\bline(\d+)\b/g)) found[i].push(depth)
    for (const child of node.children ?? []) visit(child, depth + (node.type === 'list_item' ? 1 : 0))
  }
  visit(tree, 0)
  return found.map((depths, i) => {
    const owned = /^(?:Text|Interrupter)/.test(body[i])
    assert.equal(depths.length, owned ? 1 : 0, `${JSON.stringify(sourceOf(chain, body))}: line${i} found ${depths.length} times`)
    return owned ? depths[0] : null
  })
}

// A Rocq file that lists every document whose observed depths differ from Nested02.v. It compiles only when none does.
export function generateNestedChecks(names, observe = observedDepths) {
  const out = ['From Coq Require Import List Arith.', 'Import ListNotations.', 'Require Import Nested02.',
    'Definition same (a b : option nat) : {a = b} + {a <> b}. Proof. decide equality. apply Nat.eq_dec. Defined.',
    'Definition agrees (ms : list nat) (c : list line * list (option nat)) : bool :=',
    '  if list_eq_dec same (depths (State ms true) (fst c)) (snd c) then true else false.']
  for (const [i, chain] of chains.entries()) {
    const rows = bodies.map(body => {
      const depths = observe(chain, body).map(d => d === null ? 'None' : `Some ${d}`)
      return `([${body.join('; ')}], [${depths.join('; ')}])`
    })
    out.push(`Example nested02_${i} : filter (fun c => negb (agrees [${chain.toReversed().join('; ')}] c)) [`,
      rows.join(';\n'), '] = [].', 'Proof. vm_compute. reflexivity. Qed.')
  }
  for (const name of names) out.push(`Goal True. idtac "CARVE_ASSUMPTIONS:${name}". exact I. Qed.`, `Print Assumptions ${name}.`)
  return out.join('\n') + '\n'
}
