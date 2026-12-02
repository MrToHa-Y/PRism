import { prisma } from "../config/prisma.js"
import { finishEvents, snapshotEvent } from "../realtime/analysis-events.js"
import { analysisChannel, userChannel } from "../realtime/hub.js"
import { consumeTicket, issueTicket } from "../realtime/stream-tickets.js"
import { notFound, unauthorized } from "../utils/HttpError.js"
import { assertAnalysisAccess } from "./access.service.js"

function invalidTicket() {
  return unauthorized("UNAUTHORIZED", "Билет потока недействителен, истёк или уже использован")
}

export async function issueAnalysisTicket(user, analysisId) {
  await assertAnalysisAccess(user, analysisId)
  return issueTicket({ userId: user.id, analysisId })
}

export function issueInboxTicket(user) {
  return issueTicket({ userId: user.id })
}

async function take(ticket, expected) {
  const payload = ticket ? await consumeTicket(ticket, expected) : null
  if (!payload) {
    throw invalidTicket()
  }
  return payload
}

export async function resolveAnalysisStream(ticket, analysisId) {
  await take(ticket, { analysisId })
  const analysis = await prisma.analysis.findUnique({ where: { id: analysisId } })
  if (!analysis) {
    throw notFound("NOT_FOUND", "Анализ не найден")
  }
  return {
    channels: [analysisChannel(analysisId)],
    initial: [snapshotEvent(analysis), ...finishEvents(analysis)]
  }
}

export async function resolveInboxStream(ticket) {
  const payload = await take(ticket)
  return { channels: [userChannel(payload.userId)], initial: [] }
}
