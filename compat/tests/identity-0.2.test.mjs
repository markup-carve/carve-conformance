import assert from 'node:assert/strict'
import test from 'node:test'
import { compareResult } from '../scripts/compat/engines-native-0.2.mjs'
import { interchange, parseTree, writeSource } from '../scripts/compat/engines-0.2.mjs'
import { interchangeView, semantics } from '../scripts/compat/trees-0.2.mjs'

test('interchange retains host IDs even on nodes joined by source normalization', () => {
  const tree = parseTree('one\ntwo\n')
  const paragraph = tree.children[0]
  paragraph.id = 'p'
  paragraph.children.forEach((node, i) => { node.id = String(i) })
  assert.deepEqual(interchangeView(interchange(tree)), interchangeView(tree))
  const plain = parseTree(writeSource(tree))
  assert.deepEqual(semantics(plain), semantics(tree))
  for (const i of [0, 1, 2]) {
    const changed = structuredClone(tree)
    delete changed.children[0].children[i].id
    assert.equal(compareResult({ call: 'decodeTree' }, { ok: tree }, { ok: changed }).sameSemantics, false)
  }
})

test('authored IDs remain part of the source comparison', () => {
  const authored = parseTree('{#a}\ntext\n')
  assert.notDeepEqual(semantics(authored), semantics(parseTree('text\n')))
  assert.deepEqual(interchangeView(authored).identities, {})
})
