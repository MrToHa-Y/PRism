import { describe, expect, it } from "vitest"
import { parsePrUrl } from "../src/index.js"

const expected = {
  owner: "openfield",
  repo: "tinyparse",
  number: 427,
  fullName: "openfield/tinyparse",
  prKey: "openfield/tinyparse#427"
}

describe("parsePrUrl", () => {
  it.each([
    "https://github.com/openfield/tinyparse/pull/427",
    "https://github.com/openfield/tinyparse/pull/427/",
    "https://github.com/openfield/tinyparse/pull/427/files",
    "https://github.com/openfield/tinyparse/pull/427/commits",
    "https://github.com/openfield/tinyparse/pull/427/commits/a1b2c3d",
    "https://github.com/openfield/tinyparse/pull/427?diff=split",
    "https://github.com/openfield/tinyparse/pull/427/files?w=1#diff-abc",
    "https://github.com/openfield/tinyparse/pull/427#issuecomment-1",
    "http://www.github.com/openfield/tinyparse/pull/427",
    "  https://github.com/openfield/tinyparse/pull/427  "
  ])("parses %s", (url) => {
    expect(parsePrUrl(url)).toEqual(expected)
  })

  it("keeps dots and dashes in repository names", () => {
    expect(parsePrUrl("https://github.com/mrtoha/prism.js-core/pull/1")).toMatchObject({
      repo: "prism.js-core",
      prKey: "mrtoha/prism.js-core#1"
    })
  })

  it.each([
    "",
    "not a url",
    "https://gitlab.com/openfield/tinyparse/merge_requests/1",
    "https://github.com/openfield/tinyparse/issues/427",
    "https://github.com/openfield/tinyparse/pull/",
    "https://github.com/openfield/tinyparse/pull/abc",
    "https://github.com/openfield/tinyparse/pull/0",
    "https://github.com/openfield/pull/427",
    "https://github.com/openfield/../pull/1",
    "https://evilgithub.com/openfield/tinyparse/pull/1",
    "javascript:alert(1)"
  ])("rejects %s", (url) => {
    expect(parsePrUrl(url)).toBeNull()
  })

  it("rejects non-strings", () => {
    expect(parsePrUrl(null)).toBeNull()
    expect(parsePrUrl(427)).toBeNull()
  })
})
