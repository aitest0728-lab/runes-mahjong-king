/** Repeatable random numbers (sfc32), so any match can be replayed from its seed. */
export function randomFrom(seed: readonly number[], stream: number): () => number {
  let [a, b, c, d] = [seed[0] | 0, seed[1] | 0, seed[2] | 0, (seed[3] ^ Math.imul(stream + 1, 0x9e3779b9)) | 0]
  const next = () => {
    const t = (((a + b) | 0) + d) | 0
    d = (d + 1) | 0
    a = b ^ (b >>> 9)
    b = (c + (c << 3)) | 0
    c = (c << 21) | (c >>> 11)
    c = (c + t) | 0
    return (t >>> 0) / 4294967296
  }
  for (let i = 0; i < 15; i++) next()
  return next
}

export function shuffle<T>(items: T[], random: () => number): T[] {
  for (let i = items.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1))
    ;[items[i], items[j]] = [items[j], items[i]]
  }
  return items
}
