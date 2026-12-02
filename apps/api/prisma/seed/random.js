const UINT32 = 4294967296

export function mulberry32(seed) {
  let state = seed >>> 0
  return function next() {
    state = (state + 0x6d2b79f5) >>> 0
    let value = state
    value = Math.imul(value ^ (value >>> 15), value | 1)
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61)
    return ((value ^ (value >>> 14)) >>> 0) / UINT32
  }
}

export function int(rand, min, max) {
  return min + Math.floor(rand() * (max - min + 1))
}

export function between(rand, min, max) {
  return min + rand() * (max - min)
}

export function chance(rand, probability) {
  return rand() < probability
}

export function pick(rand, items) {
  return items[Math.floor(rand() * items.length)]
}

export function weighted(rand, entries) {
  const total = entries.reduce((sum, [, weight]) => sum + weight, 0)
  let point = rand() * total
  for (const [value, weight] of entries) {
    point -= weight
    if (point < 0) {
      return value
    }
  }
  return entries.at(-1)[0]
}

export function hex(rand, length) {
  let result = ""
  while (result.length < length) {
    result += Math.floor(rand() * UINT32)
      .toString(16)
      .padStart(8, "0")
  }
  return result.slice(0, length)
}
