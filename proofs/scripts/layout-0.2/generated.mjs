import assert from 'node:assert/strict'
import { parse } from 'carve-next2'

export const sequences = (alphabet, length) =>
  length === 0 ? [[]] : sequences(alphabet, length - 1).flatMap(head => alphabet.map(l => [...head, l]))

// Reproducible random bodies of `min` to `max` lines.
export function randomBodies(alphabet, count, min, max, seed = 7) {
  const next = n => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) % n
  return Array.from({ length: count }, () => Array.from({ length: min + next(max - min + 1) }, () => alphabet[next(alphabet.length)]))
}

// Calls visit(i, node, context) for every text that holds the label `x<i>` of source line i.
export function labels(source, enter, context, visit, tree = parse(source)) {
  const walk = (node, ctx) => {
    for (const [, i] of (node.value ?? '').matchAll(/\bx(\d+)\b/g)) visit(Number(i), node, ctx)
    for (const [index, child] of (node.children ?? []).entries()) walk(child, enter(ctx, child, node, index))
  }
  walk(tree, context)
}

export function once(found, i, value, source) {
  assert.ok(!(i in found), `${JSON.stringify(source)}: line ${i} found twice`)
  found[i] = value
}

// A Rocq file that lists the documents the model predicts wrongly. It compiles only when there are none.
export function generateModelChecks({ file, predict, documents }, names) {
  const module = file.replace(/\.v$/, '')
  const out = ['From Coq Require Import List Arith.', 'Import ListNotations.', `Require Import ${module}.`,
    `Definition predict := ${predict}.`,
    'Definition same : forall a b : ltac:(let t := type of predict in match t with _ -> ?r => exact r end), {a = b} + {a <> b}.',
    'Proof. repeat decide equality. Defined.']
  const rows = documents().map(({ input, expected }) => `(${input}, ${expected})`)
  assert.ok(rows.length > 0, `${file}: no documents`)
  for (let i = 0; i < rows.length; i += 3000) {
    out.push(`Example generated_${i} : filter (fun c => if same (predict (fst c)) (snd c) then false else true) [`,
      rows.slice(i, i + 3000).join(';\n'), '] = [].', 'Proof. vm_compute. reflexivity. Qed.')
  }
  for (const name of names) out.push(`Goal True. idtac "CARVE_ASSUMPTIONS:${name}". exact I. Qed.`, `Print Assumptions ${name}.`)
  return out.join('\n') + '\n'
}
