export function formatNumber(value) {
  return String(Math.trunc(value)).replace(/\B(?=(\d{3})+(?!\d))/g, " ")
}

export function plural(count, [one, few, many]) {
  const n = Math.abs(count) % 100
  const last = n % 10
  if (n > 10 && n < 20) {
    return many
  }
  if (last === 1) {
    return one
  }
  if (last >= 2 && last <= 4) {
    return few
  }
  return many
}

export function countWith(count, forms) {
  return `${formatNumber(count)} ${plural(count, forms)}`
}

export function percent(ratio) {
  return `${Math.round(ratio * 100)}%`
}

export function quote(text, max = 80) {
  const clean = String(text).replace(/\s+/g, " ").trim()
  if (clean.length <= max) {
    return clean
  }
  const cut = clean.slice(0, max - 1)
  const space = cut.lastIndexOf(" ")
  return `${space > max / 2 ? cut.slice(0, space) : cut}…`
}

export function listFiles(files, max = 3) {
  const shown = files.slice(0, max).join(", ")
  return files.length > max ? `${shown} и ещё ${files.length - max}` : shown
}

export function escapeRegExp(text) {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
}
