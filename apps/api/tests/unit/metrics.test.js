import { describe, expect, it } from "vitest"
import {
  addedLines,
  classifyFile,
  computeDiffMetrics,
  fileExtension,
  isCommentLine,
  isSensitiveFile
} from "../../src/analyzer/metrics.js"

const file = (filename, lines, extra = {}) => ({
  filename,
  status: "modified",
  additions: lines.length,
  deletions: 0,
  patch: ["@@ -1,0 +1,1 @@", ...lines.map((line) => `+${line}`)].join("\n"),
  ...extra
})

describe("classifyFile", () => {
  it.each([
    ["src/parser.js", "code"],
    ["lib/core/engine.py", "code"],
    ["cmd/main.go", "code"],
    ["test/parser.test.js", "test"],
    ["tests/test_parser.py", "test"],
    ["src/__tests__/a.js", "test"],
    ["src/parser.spec.ts", "test"],
    ["pkg/reader_test.go", "test"],
    ["README.md", "doc"],
    ["docs/api/stream.md", "doc"],
    ["CHANGELOG.md", "doc"],
    ["guide.rst", "doc"],
    [".github/workflows/ci.yml", "ci"],
    [".gitlab-ci.yml", "ci"],
    ["Jenkinsfile", "ci"],
    ["package-lock.json", "lock"],
    ["web/yarn.lock", "lock"],
    ["go.sum", "lock"],
    ["Cargo.lock", "lock"],
    ["package.json", "config"],
    ["requirements.txt", "config"],
    ["Dockerfile", "config"],
    ["infra/docker-compose.dev.yml", "config"],
    ["tsconfig.json", "config"],
    ["assets/logo.png", "other"],
    ["Makefile", "other"]
  ])("%s → %s", (path, kind) => {
    expect(classifyFile(path)).toBe(kind)
  })
})

describe("isSensitiveFile", () => {
  it("CI, зависимости, lock-файлы и Docker считаются чувствительными", () => {
    for (const path of [
      ".github/workflows/ci.yml",
      "package.json",
      "pnpm-lock.yaml",
      "Dockerfile",
      "go.mod"
    ]) {
      expect(isSensitiveFile(path)).toBe(true)
    }
  })

  it("обычный код и документы — нет", () => {
    expect(isSensitiveFile("src/index.js")).toBe(false)
    expect(isSensitiveFile("README.md")).toBe(false)
  })
})

describe("fileExtension", () => {
  it("берёт расширение имени файла в нижнем регистре", () => {
    expect(fileExtension("src/A.JS")).toBe("js")
    expect(fileExtension("dir.v2/Makefile")).toBe("")
    expect(fileExtension(".gitignore")).toBe("")
  })
})

describe("isCommentLine", () => {
  it.each([
    ["  // note", "js", true],
    ["/* block */", "ts", true],
    [" * continued", "js", true],
    ["const a = 1 // trailing", "js", false],
    ["# comment", "py", true],
    ['"""Docstring"""', "py", true],
    ["'''Docstring'''", "py", true],
    ["#!/usr/bin/env python", "py", false],
    ["#include <stdio.h>", "c", false],
    ["-- select", "sql", true],
    ["<!-- note -->", "html", true],
    ["# heading", "js", false],
    ["// not a comment in python", "py", false],
    ["# fallback", "unknown", true],
    ["", "js", false]
  ])("%j (.%s) → %s", (line, ext, expected) => {
    expect(isCommentLine(line, ext)).toBe(expected)
  })
})

describe("addedLines", () => {
  it("берёт только строки с + без заголовка +++", () => {
    const patch = "--- a/x\n+++ b/x\n@@ -1,2 +1,2 @@\n-old\n+new\n context"
    expect(addedLines(patch)).toEqual(["new"])
  })

  it("пустой патч даёт пустой список", () => {
    expect(addedLines("")).toEqual([])
    expect(addedLines(undefined)).toEqual([])
  })
})

describe("computeDiffMetrics", () => {
  it("считает файлы, строки и долю комментариев только по коду", () => {
    const metrics = computeDiffMetrics([
      file("src/a.js", ["// one", "const a = 1", "", "// two", "const b = 2"]),
      file("src/b.py", ["# three", "x = 1"]),
      file("test/a.test.js", ["// test comment", "it()"]),
      file("README.md", ["<!-- doc -->", "text"], { deletions: 3 })
    ])
    expect(metrics).toEqual({
      filesChanged: 4,
      additions: 11,
      deletions: 3,
      codeFiles: 2,
      testFiles: 1,
      docFiles: 1,
      sensitiveFiles: [],
      addedCodeLines: 6,
      addedCommentLines: 3,
      commentRatio: 0.5,
      onlyDocs: false
    })
  })

  it("onlyDocs и чувствительные пути", () => {
    expect(computeDiffMetrics([file("README.md", ["a"]), file("docs/x.md", ["b"])]).onlyDocs).toBe(
      true
    )
    const metrics = computeDiffMetrics([
      file(".github/workflows/ci.yml", ["run: x"]),
      file("package.json", ["{}"])
    ])
    expect(metrics.sensitiveFiles).toEqual([".github/workflows/ci.yml", "package.json"])
    expect(metrics.onlyDocs).toBe(false)
    expect(metrics.codeFiles).toBe(0)
  })

  it("пустой дифф и файлы без патча не ломают расчёт", () => {
    expect(computeDiffMetrics([])).toMatchObject({
      filesChanged: 0,
      commentRatio: 0,
      onlyDocs: false
    })
    const metrics = computeDiffMetrics([
      { filename: "src/big.js", status: "modified", additions: 5000 }
    ])
    expect(metrics).toMatchObject({
      codeFiles: 1,
      additions: 5000,
      deletions: 0,
      addedCodeLines: 0,
      commentRatio: 0
    })
  })

  it("уважает заранее вычисленный kind", () => {
    const metrics = computeDiffMetrics([{ ...file("src/a.js", ["// x"]), kind: "test" }])
    expect(metrics).toMatchObject({ codeFiles: 0, testFiles: 1, addedCodeLines: 0 })
  })

  it("округляет долю до 4 знаков", () => {
    const metrics = computeDiffMetrics([file("src/a.js", ["// a", "b", "c"])])
    expect(metrics.commentRatio).toBe(0.3333)
  })
})
