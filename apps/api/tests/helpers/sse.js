import http from "node:http"
import app from "../../src/app.js"

export function startServer() {
  return new Promise((resolve) => {
    const server = app.listen(0, "127.0.0.1", () => resolve(server))
  })
}

export function stopServer(server) {
  return new Promise((resolve) => {
    server.closeAllConnections()
    server.close(() => resolve())
  })
}

function parseBlock(block) {
  const event = { type: "message", data: "" }
  for (const line of block.split("\n")) {
    if (line.startsWith("event: ")) {
      event.type = line.slice(7)
    } else if (line.startsWith("data: ")) {
      event.data += line.slice(6)
    } else if (line.startsWith("retry: ")) {
      event.type = "retry"
      event.data = line.slice(7)
    } else if (line.startsWith(":")) {
      event.type = "comment"
      event.data = line.slice(1).trim()
    }
  }
  if (event.data && event.type !== "retry" && event.type !== "comment") {
    event.data = JSON.parse(event.data)
  }
  return event
}

export function openStream(server, path) {
  const { port } = server.address()
  const events = []
  const waiters = []
  let buffer = ""
  let resolveEnd
  const ended = new Promise((resolve) => {
    resolveEnd = resolve
  })

  function check() {
    for (const waiter of [...waiters]) {
      const found = events.find(waiter.match)
      if (found) {
        waiters.splice(waiters.indexOf(waiter), 1)
        waiter.resolve(found)
      }
    }
  }

  const ready = new Promise((resolve, reject) => {
    const req = http.get({ host: "127.0.0.1", port, path }, (res) => {
      res.setEncoding("utf8")
      res.on("data", (chunk) => {
        buffer += chunk
        const blocks = buffer.split("\n\n")
        buffer = blocks.pop()
        for (const block of blocks.filter(Boolean)) {
          events.push(parseBlock(block))
        }
        check()
      })
      res.on("end", () => resolveEnd())
      res.on("close", () => resolveEnd())
      resolve({ res, req })
    })
    req.on("error", reject)
  })

  return {
    events,
    ended,
    ready,
    async status() {
      return (await ready).res.statusCode
    },
    async headers() {
      return (await ready).res.headers
    },
    waitFor(type) {
      return new Promise((resolve) => {
        waiters.push({ match: (event) => event.type === type, resolve })
        check()
      })
    },
    async close() {
      const { req } = await ready
      req.destroy()
      await ended
    },
    types() {
      return events.filter((event) => !["retry", "comment"].includes(event.type)).map((e) => e.type)
    }
  }
}
