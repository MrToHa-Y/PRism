const PR_URL =
  /^https?:\/\/(?:www\.)?github\.com\/([A-Za-z0-9-]{1,39})\/([A-Za-z0-9._-]{1,100})\/pull\/(\d{1,9})(?:\/(?:files|commits|checks|changes)(?:\/[^\s?#]*)?)?\/?(?:[?#][^\s]*)?$/

export const PR_URL_PATTERN = PR_URL

export function parsePrUrl(url) {
  if (typeof url !== "string") {
    return null
  }
  const match = url.trim().match(PR_URL)
  if (!match) {
    return null
  }
  const [, owner, repo, rawNumber] = match
  const number = Number(rawNumber)
  if (!Number.isSafeInteger(number) || number < 1 || repo === "." || repo === "..") {
    return null
  }
  const fullName = `${owner}/${repo}`
  return { owner, repo, number, fullName, prKey: `${fullName}#${number}` }
}
