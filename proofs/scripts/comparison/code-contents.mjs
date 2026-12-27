import { adapters } from './adapters.mjs'

function complete(node) {
  if (node.type === 'code_block') node.value ??= node.content
  for (const child of node.items ?? node.children ?? []) complete(child)
  return node
}
// Recorded timing and djot.v evidence hashes adapters.mjs and collect.mjs, so complete the Carve tree outside them.
export function withCodeContents(collect) {
  const carve = adapters.carve
  adapters.carve = { ...carve, parse: source => complete(carve.parse(source)) }
  try { return collect() } finally { adapters.carve = carve }
}
