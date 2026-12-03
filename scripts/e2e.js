import { DEMO_USERS } from "../apps/api/prisma/seed/users.js"

const args = process.argv.slice(2)
const force = args.includes("--force")
const BASE = (args.find((arg) => arg.startsWith("http")) ?? "http://localhost:8080").replace(
  /\/$/,
  ""
)
const ORIGIN = new URL(BASE).origin
const BEHIND_PROXY = new URL(BASE).port === "8080"

const REFERENCE = [
  ["openfield/tinyparse", 412, 8, "CLEAN"],
  ["openfield/tinyparse", 418, 14, "CLEAN"],
  ["openfield/tinyparse", 421, 41, "REVIEW"],
  ["openfield/tinyparse", 425, 66, "SLOP"],
  ["openfield/tinyparse", 427, 78, "SLOP"],
  ["openfield/kvcache", 88, 72, "SLOP"]
]

const results = []
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

function record(id, name, ok, detail = "") {
  results.push({ id, name, status: ok === null ? "SKIP" : ok ? "PASS" : "FAIL", detail })
}

async function check(id, name, fn) {
  try {
    const detail = await fn()
    record(id, name, true, detail ?? "")
  } catch (error) {
    record(id, name, false, error.message)
  }
}

function expect(condition, message) {
  if (!condition) {
    throw new Error(message)
  }
}

function cookieFrom(response) {
  const raw = response.headers.getSetCookie?.() ?? []
  const value = raw.map((item) => item.split(";")[0]).find((item) => item.startsWith("prism_rt="))
  return value ?? null
}

async function call(method, path, { token, body, cookie, origin = true } = {}) {
  const headers = { accept: "application/json" }
  if (body !== undefined) {
    headers["content-type"] = "application/json"
  }
  if (token) {
    headers.authorization = `Bearer ${token}`
  }
  if (cookie) {
    headers.cookie = cookie
  }
  if (origin) {
    headers.origin = ORIGIN
  }
  const response = await fetch(`${BASE}${path}`, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body)
  })
  const type = response.headers.get("content-type") ?? ""
  const data = type.includes("json") ? await response.json() : await response.text()
  return { status: response.status, data, cookie: cookieFrom(response), headers: response.headers }
}

function decodeJwt(token) {
  return JSON.parse(Buffer.from(token.split(".")[1], "base64url").toString("utf8"))
}

function hasSecret(value) {
  return JSON.stringify(value).includes("passwordHash")
}

async function login(user) {
  const res = await call("POST", "/api/auth/login", {
    body: { email: user.email, password: user.password }
  })
  expect(res.status === 200, `вход ${user.email}: ${res.status}`)
  return { token: res.data.accessToken, cookie: res.cookie }
}

async function waitDone(token, id) {
  for (let attempt = 0; attempt < 80; attempt += 1) {
    const res = await call("GET", `/api/analyses/${id}`, { token })
    if (["DONE", "FAILED"].includes(res.data.status)) {
      return res.data
    }
    await sleep(250)
  }
  throw new Error(`анализ ${id} не завершился за 20 с`)
}

async function readStream(path, ms) {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), ms)
  let text = ""
  try {
    const response = await fetch(`${BASE}${path}`, { signal: controller.signal })
    const reader = response.body.getReader()
    const decoder = new TextDecoder()
    while (!text.includes("event: done") && !text.includes("event: snapshot")) {
      const { value, done } = await reader.read()
      if (done) {
        break
      }
      text += decoder.decode(value)
    }
  } catch (error) {
    if (error.name !== "AbortError") {
      throw error
    }
  } finally {
    clearTimeout(timer)
    controller.abort()
  }
  return text
}

async function main() {
  const local = /localhost:(3000|5173)$/.test(ORIGIN)
  if (local && !force) {
    console.error(
      "Скрипт создаёт пользователей и анализы. Запускайте его на стенде npm run demo (http://localhost:8080).\nДля рабочего сервера добавьте --force, если согласны на тестовые записи в базе."
    )
    process.exit(2)
  }
  console.log(`PRism e2e → ${BASE}\n`)

  const health = await call("GET", "/api/health").catch(() => null)
  if (!health) {
    console.error(`Сервер ${BASE} не отвечает. Запустите npm run demo и повторите.`)
    process.exit(2)
  }

  await check("F-35", "health и ready", async () => {
    const ready = await call("GET", "/api/ready")
    expect(health.status === 200 && ready.status === 200, `${health.status} / ${ready.status}`)
    return "200 / 200"
  })

  await check("F-36", "/metrics закрыт снаружи", async () => {
    const res = await call("GET", "/metrics")
    if (!BEHIND_PROXY) {
      return `напрямую в API: ${res.status} (снаружи закрывает nginx/Caddy)`
    }
    expect(res.status === 403, `ожидали 403, пришло ${res.status}`)
    return "403 через nginx"
  })

  await check("F-37", "Swagger UI", async () => {
    const res = await call("GET", "/api/docs/")
    expect(res.status === 200 && String(res.data).includes("swagger"), `статус ${res.status}`)
    return "/api/docs/ отдаёт Swagger UI"
  })

  const config = await call("GET", "/api/config")
  const flags = config.data?.flags ?? config.data ?? {}

  await check("F-25", "каталог правил публичный, 20 правил с советами", async () => {
    const res = await call("GET", "/api/rules")
    const rules = res.data.data ?? res.data
    expect(res.status === 200 && rules.length === 20, `правил ${rules.length}`)
    expect(
      rules.every((rule) => rule.howToAvoid),
      "у правила нет совета"
    )
    return `20 правил, 7 категорий: ${new Set(rules.map((rule) => rule.category)).size}`
  })

  await check("DEMO", "6 эталонных отчётов без входа", async () => {
    const res = await call("GET", "/api/demo/analyses")
    expect(res.status === 200 && res.data.length === 6, `эталонов ${res.data.length}`)
    const scores = res.data.map((item) => item.score).join("/")
    expect(scores === "8/14/41/66/78/72", `скоры ${scores}`)
    return scores
  })

  const stamp = Date.now()
  const person = { email: `e2e-${stamp}@example.com`, password: "E2eCheck123!", name: "E2E Тест" }
  let personAuth = null

  await check("F-01", "регистрация: 201 USER, role → 400, повтор → 409", async () => {
    const withRole = await call("POST", "/api/auth/register", {
      body: { ...person, role: "ADMIN" }
    })
    const limited =
      "лимит 5 регистраций в час с одного адреса (429): защита работает, повторите позже или пересоздайте стенд"
    expect(withRole.status !== 429, limited)
    expect(withRole.status === 400, `role в теле: ${withRole.status}`)
    const created = await call("POST", "/api/auth/register", { body: person })
    expect(created.status !== 429, limited)
    expect(created.status === 201, `регистрация: ${created.status}`)
    expect(created.data.role === "USER", `роль ${created.data.role}`)
    expect(!hasSecret(created.data), "в ответе passwordHash")
    const again = await call("POST", "/api/auth/register", { body: person })
    expect(again.status !== 429, limited)
    expect(again.status === 409, `повтор: ${again.status}`)
    return "400 → 201 USER → 409"
  })

  await check("F-02", "вход: JWT { sub, role }, одинаковый 401", async () => {
    personAuth = await login(person)
    const payload = decodeJwt(personAuth.token)
    expect(payload.sub && payload.role === "USER", "в токене нет sub/role")
    const wrong = await call("POST", "/api/auth/login", {
      body: { email: person.email, password: "Wrong-password-1" }
    })
    const missing = await call("POST", "/api/auth/login", {
      body: { email: `nobody-${stamp}@example.com`, password: "Wrong-password-1" }
    })
    expect(wrong.status === 401 && missing.status === 401, `${wrong.status} / ${missing.status}`)
    expect(wrong.data.error.message === missing.data.error.message, "сообщения 401 различаются")
    return "200, sub и role в токене, 401 одинаковый"
  })

  await check("F-03", "GET /auth/me", async () => {
    const me = await call("GET", "/api/auth/me", { token: personAuth.token })
    const anonymous = await call("GET", "/api/auth/me")
    expect(me.status === 200 && !hasSecret(me.data), `me: ${me.status}`)
    expect(anonymous.status === 401, `без токена: ${anonymous.status}`)
    return "200 без passwordHash, без токена 401"
  })

  await check("F-04", "refresh с ротацией и защитой от повтора", async () => {
    const auth = await login(person)
    const first = await call("POST", "/api/auth/refresh", { cookie: auth.cookie })
    expect(first.status === 200 && first.cookie && first.cookie !== auth.cookie, "нет новой cookie")
    const foreign = await call("POST", "/api/auth/refresh", { cookie: first.cookie, origin: false })
    expect(foreign.status === 403, `без Origin: ${foreign.status}`)
    await sleep(10500)
    const replay = await call("POST", "/api/auth/refresh", { cookie: auth.cookie })
    expect(
      replay.status === 401 && replay.data.error.code === "TOKEN_REUSE",
      `повтор: ${replay.status}`
    )
    const family = await call("POST", "/api/auth/refresh", { cookie: first.cookie })
    expect(family.status === 401, `семья не отозвана: ${family.status}`)
    return "новая cookie, без Origin 403, повтор 401 TOKEN_REUSE, семья отозвана"
  })

  await check("F-05", "выход и выход везде", async () => {
    const auth = await login(person)
    const out = await call("POST", "/api/auth/logout", { token: auth.token, cookie: auth.cookie })
    expect([200, 204].includes(out.status), `logout: ${out.status}`)
    const after = await call("POST", "/api/auth/refresh", { cookie: auth.cookie })
    expect(after.status === 401, `refresh после выхода: ${after.status}`)
    const one = await login(person)
    const two = await login(person)
    const all = await call("POST", "/api/auth/logout-all", { token: one.token, cookie: one.cookie })
    expect([200, 204].includes(all.status), `logout-all: ${all.status}`)
    const other = await call("POST", "/api/auth/refresh", { cookie: two.cookie })
    expect(other.status === 401, `другая сессия жива: ${other.status}`)
    personAuth = await login(person)
    return "сессии отозваны"
  })

  const admin = await login(DEMO_USERS.admin)
  const maintainer = await login(DEMO_USERS.maintainer)

  await check("F-06", "сессии: список и чужая → 403/404", async () => {
    const list = await call("GET", "/api/auth/sessions", { token: maintainer.token })
    expect(
      list.status === 200 && Array.isArray(list.data.data ?? list.data),
      `список: ${list.status}`
    )
    const mine = await call("GET", "/api/auth/sessions", { token: personAuth.token })
    const familyId = (mine.data.data ?? mine.data)[0]?.familyId
    const foreign = await call("DELETE", `/api/auth/sessions/${familyId}`, {
      token: maintainer.token
    })
    expect([403, 404].includes(foreign.status), `чужая сессия: ${foreign.status}`)
    return `сессий ${(list.data.data ?? list.data).length}, чужая → ${foreign.status}`
  })

  const created = {}
  await check("F-07/F-08", "анализ 6 эталонных PR в режиме фикстур", async () => {
    const lines = []
    for (const [repo, number, score, verdict] of REFERENCE) {
      const res = await call("POST", "/api/analyses", {
        token: maintainer.token,
        body: { prUrl: `https://github.com/${repo}/pull/${number}` }
      })
      if (res.status === 409) {
        const existing = res.data.error.details?.[0]?.analysisId
        created[number] = await waitDone(maintainer.token, existing)
      } else {
        expect(res.status === 201, `${repo}#${number}: ${res.status} ${JSON.stringify(res.data)}`)
        created[number] = await waitDone(maintainer.token, res.data.id)
      }
      const done = created[number]
      expect(
        done.score === score && done.verdict === verdict,
        `${repo}#${number}: ${done.score} ${done.verdict}, ожидали ${score} ${verdict}`
      )
      lines.push(`#${number} ${done.score}`)
    }
    const unknown = await call("POST", "/api/analyses", {
      token: maintainer.token,
      body: { prUrl: "https://github.com/openfield/tinyparse/pull/9999" }
    })
    expect(unknown.status === 404, `неизвестный PR: ${unknown.status}`)
    return `${lines.join(", ")}; неизвестный PR → 404`
  })

  await check("F-15", "повтор того же коммита → 409 с id отчёта", async () => {
    const again = await call("POST", "/api/analyses", {
      token: maintainer.token,
      body: { prUrl: "https://github.com/openfield/kvcache/pull/88" }
    })
    expect(again.status === 409, `повтор: ${again.status}`)
    expect(again.data.error.details?.[0]?.analysisId, "нет analysisId в details")
    return "409 ANALYSIS_EXISTS"
  })

  await check("F-14", "PR #6: PROMPT_INJECTION и DIFF_SENSITIVE_PATHS", async () => {
    const report = created[88]
    const codes = report.signals
      .filter((signal) => signal.status === "TRIGGERED")
      .map((s) => s.rule.code)
    expect(codes.includes("PROMPT_INJECTION"), "нет PROMPT_INJECTION")
    expect(codes.includes("DIFF_SENSITIVE_PATHS"), "нет DIFF_SENSITIVE_PATHS")
    expect(
      report.signals.every((signal) => signal.evidence),
      "сигнал без доказательства"
    )
    return `${codes.length} сигналов с доказательствами`
  })

  await check("F-16", "PR #3: след Copilot = 0 баллов", async () => {
    const report = created[421]
    const trace = report.signals.find((signal) => signal.rule.code === "AGENT_TRACE")
    expect(report.aiTraces.length > 0, "нет следов ИИ")
    expect(!trace || trace.points === 0, `AGENT_TRACE даёт ${trace?.points}`)
    return `${report.aiTraces.join(", ")} · REVIEW из-за качества`
  })

  await check("F-17", "второе мнение LLM (кэш в демо)", async () => {
    const statuses = Object.values(created).map((item) => item.llmStatus)
    expect(
      statuses.every((status) => ["DONE", "SKIPPED", "PENDING", "LIMITED"].includes(status)),
      statuses.join(",")
    )
    return [...new Set(statuses)].join(", ")
  })

  await check("F-18", "история PR по коммитам", async () => {
    const res = await call("GET", `/api/analyses/${created[427].id}/history`, {
      token: maintainer.token
    })
    expect(res.status === 200 && (res.data.data ?? res.data).length >= 1, `статус ${res.status}`)
    return `${(res.data.data ?? res.data).length} запись`
  })

  await check("F-19", "список с фильтрами и пагинацией, отчёт с include", async () => {
    const slop = await call("GET", "/api/analyses?verdict=SLOP&limit=2&page=1", {
      token: maintainer.token
    })
    expect(slop.status === 200 && slop.data.data.length === 2, `SLOP: ${slop.status}`)
    expect(
      slop.data.data.every((item) => item.verdict === "SLOP"),
      "фильтр не сработал"
    )
    expect(slop.data.meta.total === 3, `всего SLOP ${slop.data.meta.total}`)
    const report = await call("GET", `/api/analyses/${created[427].id}`, {
      token: maintainer.token
    })
    expect(report.data.repository && report.data.signals[0].rule, "нет связанных данных")
    expect(!hasSecret(report.data), "в отчёте passwordHash")
    return `SLOP всего ${slop.data.meta.total}, страниц ${slop.data.meta.totalPages ?? "-"}`
  })

  await check("F-08b", "403: чужой анализ и правка правил пользователем", async () => {
    const foreign = await call("GET", `/api/analyses/${created[427].id}`, {
      token: personAuth.token
    })
    expect(foreign.status === 403, `чужой анализ: ${foreign.status}`)
    const rules = await call("GET", "/api/rules")
    const rule = (rules.data.data ?? rules.data)[0]
    const patch = await call("PATCH", `/api/rules/${rule.id}`, {
      token: personAuth.token,
      body: { weight: 1 }
    })
    expect(patch.status === 403, `PATCH rules пользователем: ${patch.status}`)
    const anonymous = await call("GET", "/api/analyses")
    expect(anonymous.status === 401, `без токена: ${anonymous.status}`)
    return "403 / 403 / 401"
  })

  await check("F-20", "решение пишется в аудит", async () => {
    const id = created[425].id
    const res = await call("PATCH", `/api/analyses/${id}`, {
      token: maintainer.token,
      body: { decision: "CONFIRMED_SLOP", notes: "e2e" }
    })
    expect(res.status === 200 && res.data.decision === "CONFIRMED_SLOP", `решение: ${res.status}`)
    const audit = await call("GET", "/api/audit?action=analysis.decision", { token: admin.token })
    const entry = audit.data.data.find((item) => String(item.entityId) === String(id))
    expect(entry, "записи в аудите нет")
    return "CONFIRMED_SLOP → analysis.decision в аудите"
  })

  await check("F-21", "вежливый комментарий, 3 тона, без слова «слоп»", async () => {
    const lengths = []
    for (const tone of ["neutral", "detailed", "short"]) {
      const res = await call("GET", `/api/analyses/${created[427].id}/comment?tone=${tone}`, {
        token: maintainer.token
      })
      expect(res.status === 200 && res.data.markdown, `${tone}: ${res.status}`)
      expect(!/слоп|slop/i.test(res.data.markdown), `${tone}: есть слово «слоп»`)
      lengths.push(`${tone} ${res.data.markdown.length}`)
    }
    return lengths.join(", ")
  })

  await check("F-23", "SSE с одноразовым билетом", async () => {
    const ticket = await call("POST", `/api/analyses/${created[412].id}/stream-ticket`, {
      token: maintainer.token
    })
    expect(ticket.status === 201 || ticket.status === 200, `билет: ${ticket.status}`)
    const path = `/api/analyses/${created[412].id}/events?ticket=${encodeURIComponent(ticket.data.ticket)}`
    const text = await readStream(path, 5000)
    expect(/event: (snapshot|done)/.test(text), "событий нет")
    const reuse = await call("GET", path)
    expect(reuse.status === 401, `повтор билета: ${reuse.status}`)
    return "события пришли, повтор билета → 401"
  })

  await check(
    "F-24",
    "репозитории: проверка на GitHub, пороги, удаление с анализами → 409",
    async () => {
      const missing = await call("POST", "/api/repositories", {
        token: maintainer.token,
        body: { fullName: `e2e-org/repo-${stamp}` }
      })
      expect(missing.status === 404, `несуществующий репозиторий: ${missing.status}`)
      const repositoryId = created[427].repository.id
      const duplicate = await call("POST", "/api/repositories", {
        token: maintainer.token,
        body: { fullName: created[427].repository.fullName }
      })
      expect(duplicate.status === 409, `повтор: ${duplicate.status}`)
      const before = (
        await call("GET", `/api/repositories/${repositoryId}`, { token: maintainer.token })
      ).data
      const bad = await call("PATCH", `/api/repositories/${repositoryId}`, {
        token: maintainer.token,
        body: { reviewThreshold: 70, slopThreshold: 60 }
      })
      expect(bad.status === 400, `review ≥ slop: ${bad.status}`)
      const ok = await call("PATCH", `/api/repositories/${repositoryId}`, {
        token: maintainer.token,
        body: { reviewThreshold: 25, slopThreshold: 55 }
      })
      expect(ok.status === 200 && ok.data.slopThreshold === 55, `пороги: ${ok.status}`)
      await call("PATCH", `/api/repositories/${repositoryId}`, {
        token: maintainer.token,
        body: { reviewThreshold: before.reviewThreshold, slopThreshold: before.slopThreshold }
      })
      const userDelete = await call("DELETE", `/api/repositories/${repositoryId}`, {
        token: personAuth.token
      })
      expect(userDelete.status === 403, `удаление пользователем: ${userDelete.status}`)
      const busy = await call("DELETE", `/api/repositories/${repositoryId}`, { token: admin.token })
      expect(busy.status === 409, `удаление с анализами: ${busy.status}`)
      return "404 → 409 → 400 → 200 (пороги возвращены) → 403 → 409"
    }
  )

  const rulesList = (await call("GET", "/api/rules")).data
  const rules = rulesList.data ?? rulesList

  await check("F-26", "веса и параметры: валидация и аудит", async () => {
    const rule = rules.find((item) => item.code === "DESC_VERBOSE")
    const badParams = await call("PATCH", `/api/rules/${rule.id}`, {
      token: admin.token,
      body: { params: { unknownParam: "x" } }
    })
    expect(badParams.status === 400, `неверные params: ${badParams.status}`)
    const changed = await call("PATCH", `/api/rules/${rule.id}`, {
      token: admin.token,
      body: { weight: rule.weight + 1 }
    })
    expect(
      changed.status === 200 && changed.data.weight === rule.weight + 1,
      `вес: ${changed.status}`
    )
    const restored = await call("PATCH", `/api/rules/${rule.id}`, {
      token: admin.token,
      body: { weight: rule.weight }
    })
    expect(restored.status === 200, "вес не вернулся")
    const audit = await call("GET", "/api/audit?entity=Rule", { token: admin.token })
    expect(audit.data.data.length >= 2, "нет записей аудита по правилу")
    return `${rule.code}: 400 на params, вес ${rule.weight} → ${rule.weight + 1} → ${rule.weight}`
  })

  await check("F-27", "симулятор «что если» ничего не сохраняет", async () => {
    const before = (await call("GET", "/api/rules")).data
    const res = await call("POST", "/api/rules/simulate", {
      token: admin.token,
      body: { weights: { AUTHOR_NEW_ACCOUNT: 30, AUTHOR_PR_BURST: 30 } }
    })
    expect(res.status === 200 && res.data.before && res.data.after, `симулятор: ${res.status}`)
    const after = (await call("GET", "/api/rules")).data
    expect(JSON.stringify(before) === JSON.stringify(after), "правила изменились")
    return `изменений ${res.data.changed}, FP resolved ${res.data.falsePositivesResolved}, TP lost ${res.data.truePositivesLost}`
  })

  await check("F-28", "точность правил", async () => {
    const res = await call("GET", "/api/stats/rules", { token: admin.token })
    const rows = res.data.data ?? res.data
    expect(res.status === 200 && rows.length === 20, `статус ${res.status}`)
    const withData = rows.filter((row) => row.n > 0).length
    return `правил с решениями: ${withData}`
  })

  await check("F-29", "список доверия: DENOUNCED → 100/SLOP, VOUCHED убирает author", async () => {
    const report = created[418]
    const login = report.authorLogin
    const denounce = await call("POST", "/api/trust", {
      token: admin.token,
      body: { login, status: "DENOUNCED", reason: "e2e" }
    })
    expect(
      denounce.status === 201,
      `DENOUNCED: ${denounce.status} ${JSON.stringify(denounce.data)}`
    )
    await call("POST", `/api/analyses/${report.id}/rerun`, { token: maintainer.token })
    const denounced = await waitDone(maintainer.token, report.id)
    expect(denounced.score === 100 && denounced.verdict === "SLOP", `${denounced.score}`)
    await call("PATCH", `/api/trust/${denounce.data.id}`, {
      token: admin.token,
      body: { status: "VOUCHED" }
    })
    await call("POST", `/api/analyses/${report.id}/rerun`, { token: maintainer.token })
    const vouched = await waitDone(maintainer.token, report.id)
    expect(vouched.categoryPoints.author === 0, `author ${vouched.categoryPoints.author}`)
    await call("DELETE", `/api/trust/${denounce.data.id}`, { token: admin.token })
    await call("POST", `/api/analyses/${report.id}/rerun`, { token: maintainer.token })
    const back = await waitDone(maintainer.token, report.id)
    return `${login}: 100 SLOP → author 0 → снова ${back.score}`
  })

  await check("F-30", "обзор и тренды, пустые дни — нули", async () => {
    const overview = await call("GET", "/api/stats/overview?days=7", { token: maintainer.token })
    const trends = await call("GET", "/api/stats/trends?days=7", { token: maintainer.token })
    expect(overview.status === 200 && overview.data.total >= 6, `обзор: ${overview.data.total}`)
    const days = trends.data.data ?? trends.data.days ?? trends.data
    expect(Array.isArray(days) && days.length >= 7, `дней ${days?.length}`)
    return `анализов за 7 дней ${overview.data.total}, точек тренда ${days.length}`
  })

  await check("F-31", "профиль автора", async () => {
    const login = created[427].authorLogin
    const res = await call("GET", `/api/contributors/${login}`, { token: maintainer.token })
    expect(res.status === 200, `статус ${res.status}`)
    return login
  })

  await check("F-32", "пользователи и роли: без passwordHash, себе нельзя", async () => {
    const list = await call("GET", "/api/users", { token: admin.token })
    expect(list.status === 200 && !hasSecret(list.data), `список: ${list.status}`)
    const me = decodeJwt(admin.token).sub
    const self = await call("PATCH", `/api/users/${me}/role`, {
      token: admin.token,
      body: { role: "USER" }
    })
    expect([400, 403, 409].includes(self.status), `смена своей роли: ${self.status}`)
    const forbidden = await call("GET", "/api/users", { token: personAuth.token })
    expect(forbidden.status === 403, `список пользователем: ${forbidden.status}`)
    return `пользователей ${list.data.meta?.total ?? list.data.data?.length}, своя роль → ${self.status}`
  })

  await check("F-33", "журнал аудита с фильтрами", async () => {
    const res = await call("GET", "/api/audit?limit=5", { token: admin.token })
    expect(res.status === 200 && res.data.data.length > 0, `статус ${res.status}`)
    expect(
      res.data.data.some((item) => item.before || item.after),
      "нет before/after"
    )
    return `записей ${res.data.meta.total}`
  })

  await check("F-34", "состояние системы", async () => {
    const res = await call("GET", "/api/system/status", { token: admin.token })
    expect(res.status === 200, `статус ${res.status}`)
    const keys = Object.keys(res.data)
    return keys.join(", ")
  })

  await check("F-19b", "удаление анализа каскадом", async () => {
    const id = created[412].id
    const res = await call("DELETE", `/api/analyses/${id}`, { token: maintainer.token })
    expect([200, 204].includes(res.status), `удаление: ${res.status}`)
    const gone = await call("GET", `/api/analyses/${id}`, { token: maintainer.token })
    expect(gone.status === 404, `после удаления: ${gone.status}`)
    return "204 → 404"
  })

  record(
    "F-09…F-13",
    "GitHub App, вебхуки, автоанализ, Check Run, лимиты GitHub",
    null,
    flags.githubApp ? "проверяются вручную по docs/final/04" : "GITHUB_APP=false на этом стенде"
  )
  record("F-22, F-38", "повторы очереди, ретеншн", null, "покрыты интеграционными тестами API")

  const width = Math.max(...results.map((row) => row.name.length))
  for (const row of results) {
    console.log(
      `${row.status.padEnd(4)}  ${row.id.padEnd(10)} ${row.name.padEnd(width)}  ${row.detail}`
    )
  }
  const failed = results.filter((row) => row.status === "FAIL").length
  const passed = results.filter((row) => row.status === "PASS").length
  console.log(
    `\nИтог: ${passed} пройдено, ${failed} с ошибкой, ${results.length - passed - failed} пропущено`
  )
  process.exitCode = failed ? 1 : 0
}

await main()
