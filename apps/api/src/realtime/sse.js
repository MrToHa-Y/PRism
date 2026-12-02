import { subscribe } from "./hub.js"

export const HEARTBEAT_MS = 15000
const RETRY_MS = 3000

const streams = new Set()

function format(type, data) {
  return `event: ${type}\ndata: ${JSON.stringify(data)}\n\n`
}

export function openSseStream(req, res, channels, { initial = [] } = {}) {
  res.writeHead(200, {
    "Content-Type": "text/event-stream; charset=utf-8",
    "Cache-Control": "no-cache, no-transform",
    Connection: "keep-alive",
    "X-Accel-Buffering": "no"
  })
  res.write(`retry: ${RETRY_MS}\n\n`)

  let closed = false
  const unsubscribers = []
  const heartbeat = setInterval(() => res.write(": ping\n\n"), HEARTBEAT_MS)
  heartbeat.unref()

  const stream = {
    send(type, data) {
      if (!closed) {
        res.write(format(type, data))
      }
    },
    close() {
      if (closed) {
        return
      }
      closed = true
      clearInterval(heartbeat)
      for (const unsubscribe of unsubscribers) {
        unsubscribe()
      }
      streams.delete(stream)
      res.end()
    }
  }

  for (const event of initial) {
    stream.send(event.type, event.data)
  }
  if (initial.some((event) => event.final)) {
    stream.close()
    return stream
  }

  for (const channel of channels) {
    unsubscribers.push(
      subscribe(channel, (event) => {
        stream.send(event.type, event.data)
        if (event.final) {
          stream.close()
        }
      })
    )
  }
  streams.add(stream)
  req.on("close", () => stream.close())
  return stream
}

export function closeAllStreams() {
  for (const stream of [...streams]) {
    stream.close()
  }
}

export function openStreamsCount() {
  return streams.size
}
