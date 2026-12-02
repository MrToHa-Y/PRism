import { prisma } from "../config/prisma.js"
import { notFound } from "../utils/HttpError.js"
import { ANALYSIS_LIST_SELECT, buildReport } from "./analysis.service.js"

function hidePeople(report) {
  return { ...report, createdBy: null, decidedBy: null, notes: null }
}

export function listReference() {
  return prisma.analysis.findMany({
    where: { isReference: true },
    select: ANALYSIS_LIST_SELECT,
    orderBy: { id: "asc" }
  })
}

export async function getReference(id) {
  const found = await prisma.analysis.findFirst({
    where: { id, isReference: true },
    select: { id: true }
  })
  if (!found) {
    throw notFound("NOT_FOUND", "Демо-отчёт не найден")
  }
  return hidePeople(await buildReport(id))
}
