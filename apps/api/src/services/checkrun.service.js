import { env } from "../config/env.js"
import { flags } from "../config/flags.js"
import { logger } from "../config/logger.js"
import { prisma } from "../config/prisma.js"
import { getInstallationOctokit } from "../integrations/github/app.js"

export const CHECK_RUN_NAME = "PRism"
export const CHECK_CONCLUSION = "neutral"
const TOP_SIGNALS = 3

const VERDICT_TEXT = {
  CLEAN: "признаков низкокачественного PR не найдено",
  REVIEW: "стоит посмотреть внимательнее",
  SLOP: "много признаков низкокачественного PR"
}

function appUrl(path) {
  return `${env.APP_URL.replace(/\/$/, "")}${path}`
}

export function buildCheckRunPayload(analysis) {
  const reportUrl = appUrl(`/app/analyses/${analysis.id}`)
  const top = [...(analysis.signals ?? [])]
    .sort((a, b) => b.points - a.points)
    .slice(0, TOP_SIGNALS)
  const lines = top.map(
    (signal) =>
      `- **${signal.rule.code}** · +${Math.round(signal.points)} — ${signal.evidence ?? signal.rule.name}`
  )
  const summary = [
    `Скор **${analysis.score}/100**, вердикт **${analysis.verdict}**: ${VERDICT_TEXT[analysis.verdict] ?? ""}.`,
    "",
    lines.length > 0 ? "Главные сигналы:" : "Ни одно правило не сработало.",
    ...lines,
    "",
    `[Полный отчёт](${reportUrl}) · [Каталог правил](${appUrl("/rules")})`,
    "",
    "PRism ничего не блокирует: решение по PR принимает мейнтейнер."
  ].join("\n")
  return {
    name: CHECK_RUN_NAME,
    head_sha: analysis.headSha,
    status: "completed",
    conclusion: CHECK_CONCLUSION,
    details_url: reportUrl,
    external_id: String(analysis.id),
    output: { title: `PRism: ${analysis.verdict} · ${analysis.score}/100`, summary }
  }
}

function loadAnalysis(analysisId) {
  return prisma.analysis.findUnique({
    where: { id: analysisId },
    include: {
      repository: {
        select: { owner: true, name: true, installationId: true, checkRunEnabled: true }
      },
      signals: { include: { rule: { select: { code: true, name: true } } } }
    }
  })
}

export async function publishCheckRun(analysisId, { getOctokit = getInstallationOctokit } = {}) {
  if (!flags.checkRuns) {
    return null
  }
  const analysis = await loadAnalysis(analysisId)
  const repository = analysis?.repository
  if (
    !analysis ||
    analysis.status !== "DONE" ||
    !repository.checkRunEnabled ||
    !repository.installationId
  ) {
    return null
  }
  try {
    const octokit = await getOctokit(repository.installationId)
    if (!octokit) {
      return null
    }
    const { head_sha: headSha, ...payload } = buildCheckRunPayload(analysis)
    const target = { owner: repository.owner, repo: repository.name }
    const response = analysis.checkRunId
      ? await octokit.rest.checks.update({
          ...target,
          check_run_id: Number(analysis.checkRunId),
          ...payload
        })
      : await octokit.rest.checks.create({ ...target, head_sha: headSha, ...payload })
    const checkRunId = String(response.data.id)
    if (checkRunId !== analysis.checkRunId) {
      await prisma.analysis.update({ where: { id: analysis.id }, data: { checkRunId } })
    }
    return checkRunId
  } catch (error) {
    logger.warn(
      { err: error.message, analysisId, status: error.status },
      "Не удалось опубликовать Check Run, анализ не затронут"
    )
    return null
  }
}
