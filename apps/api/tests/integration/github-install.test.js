import jwt from "jsonwebtoken"
import { afterEach, beforeEach, describe, expect, it } from "vitest"
import app from "../../src/app.js"
import { env } from "../../src/config/env.js"
import { flags } from "../../src/config/flags.js"
import { prisma } from "../../src/config/prisma.js"
import {
  handleCallback,
  INSTALL_AUDIENCE,
  signInstallState,
  verifyInstallState
} from "../../src/services/github-install.service.js"
import { resetWebhookMemory } from "../../src/services/webhook.service.js"
import { api } from "../helpers/api.js"
import { authHeader, loginAs } from "../helpers/auth.js"
import { createRepository, createUser } from "../helpers/factories.js"
import { sendWebhook, WEBHOOK_SECRET, webhookFixture } from "../helpers/webhooks.js"

const INSTALLATION_ID = 58123401
const APP_URL = "http://localhost:5173"

const remoteRepos = [
  {
    id: 812345601,
    name: "tinyparse",
    full_name: "openfield/tinyparse",
    owner: { login: "openfield" },
    default_branch: "main"
  },
  {
    id: 812345602,
    name: "kvcache",
    full_name: "openfield/kvcache",
    owner: { login: "openfield" },
    default_branch: "develop"
  }
]

function locationOf(res) {
  return new URL(res.headers.location)
}

beforeEach(() => {
  flags.githubApp = true
  env.GITHUB_APP_SLUG = "prism-slop-detector"
  env.GITHUB_WEBHOOK_SECRET = WEBHOOK_SECRET
})

afterEach(() => {
  flags.githubApp = false
  env.GITHUB_APP_SLUG = undefined
  env.GITHUB_WEBHOOK_SECRET = undefined
  resetWebhookMemory()
})

describe("GET /api/github/install-url", () => {
  it("ссылка на установку с подписанным state на 10 минут", async () => {
    const user = await createUser()
    const auth = authHeader((await loginAs(app, user)).accessToken)
    const res = await api().get("/api/github/install-url").set(auth).expect(200)
    const url = new URL(res.body.url)
    expect(url.origin + url.pathname).toBe(
      "https://github.com/apps/prism-slop-detector/installations/new"
    )
    const state = url.searchParams.get("state")
    expect(verifyInstallState(state)).toBe(user.id)
    const payload = jwt.decode(state)
    expect(payload).toMatchObject({
      purpose: "install",
      aud: INSTALL_AUDIENCE,
      sub: String(user.id)
    })
    expect(payload.exp - payload.iat).toBe(600)
    expect(payload.nonce).toMatch(/^[0-9a-f-]{36}$/)
  })

  it("без токена → 401, флаг выключен → 404", async () => {
    await api().get("/api/github/install-url").expect(401)
    flags.githubApp = false
    const res = await api().get("/api/github/install-url").expect(404)
    expect(res.body.error.code).toBe("FEATURE_DISABLED")
    await api().get("/api/github/callback?state=x").expect(404)
  })

  it("state нельзя использовать как access-токен, а access — как state", async () => {
    const user = await createUser()
    const { accessToken } = await loginAs(app, user)
    await api()
      .get("/api/auth/me")
      .set(authHeader(signInstallState(user.id)))
      .expect(401)
    expect(verifyInstallState(accessToken)).toBeNull()
  })
})

describe("GET /api/github/callback", () => {
  it("после вебхука installation.created привязывает репозитории к пользователю и редиректит", async () => {
    const user = await createUser()
    await sendWebhook("installation", webhookFixture("installation.created")).expect(200)
    const state = signInstallState(user.id)
    const res = await api()
      .get(
        `/api/github/callback?installation_id=${INSTALLATION_ID}&setup_action=install&state=${state}`
      )
      .expect(302)
    const location = locationOf(res)
    expect(location.origin + location.pathname).toBe(`${APP_URL}/app/repositories`)
    expect(location.searchParams.get("installed")).toBe("1")
    const repository = await prisma.repository.findFirst({
      where: { installationId: INSTALLATION_ID }
    })
    expect(repository.addedById).toBe(user.id)
  })

  it("неверный, истёкший, чужой по назначению state → редирект с INVALID_STATE", async () => {
    const user = await createUser()
    const expired = jwt.sign({ purpose: "install", nonce: "n" }, env.JWT_SECRET, {
      subject: String(user.id),
      audience: INSTALL_AUDIENCE,
      expiresIn: -10
    })
    const wrongPurpose = jwt.sign({ purpose: "other" }, env.JWT_SECRET, {
      subject: String(user.id),
      audience: INSTALL_AUDIENCE,
      expiresIn: "10m"
    })
    const foreignSecret = jwt.sign({ purpose: "install" }, "attacker-secret-0123456789abcdef", {
      subject: String(user.id),
      audience: INSTALL_AUDIENCE,
      expiresIn: "10m"
    })
    for (const state of ["garbage", expired, wrongPurpose, foreignSecret, ""]) {
      const res = await api()
        .get(`/api/github/callback?installation_id=${INSTALLATION_ID}&state=${state}`)
        .expect(302)
      expect(locationOf(res).searchParams.get("install")).toBe("error")
      expect(locationOf(res).searchParams.get("code")).toBe("INVALID_STATE")
    }
    expect(await prisma.repository.count()).toBe(0)
  })

  it("state удалённого пользователя → INVALID_STATE", async () => {
    const user = await createUser()
    const state = signInstallState(user.id)
    await prisma.user.delete({ where: { id: user.id } })
    const res = await api()
      .get(`/api/github/callback?installation_id=${INSTALLATION_ID}&state=${state}`)
      .expect(302)
    expect(locationOf(res).searchParams.get("code")).toBe("INVALID_STATE")
  })

  it("setup_action=request → install=requested; нет installation_id → NO_INSTALLATION", async () => {
    const user = await createUser()
    const state = signInstallState(user.id)
    const requested = await api()
      .get(`/api/github/callback?setup_action=request&state=${state}`)
      .expect(302)
    expect(locationOf(requested).searchParams.get("install")).toBe("requested")
    const missing = await api().get(`/api/github/callback?state=${state}`).expect(302)
    expect(locationOf(missing).searchParams.get("code")).toBe("NO_INSTALLATION")
  })

  it("installation_id не число → 400", async () => {
    const res = await api().get("/api/github/callback?installation_id=abc&state=x").expect(400)
    expect(res.body.error.code).toBe("VALIDATION_ERROR")
  })
})

describe("handleCallback с репозиториями от GitHub", () => {
  it("создаёт и обновляет репозитории, не перезаписывает владельца, пишет аудит", async () => {
    const user = await createUser()
    const owner = await createUser()
    const existing = await createRepository(owner, { owner: "openfield", name: "kvcache" })
    const url = await handleCallback(
      {
        installation_id: INSTALLATION_ID,
        setup_action: "install",
        state: signInstallState(user.id)
      },
      { listRepos: async (id) => (id === INSTALLATION_ID ? remoteRepos : []) }
    )
    expect(new URL(url).searchParams.get("installed")).toBe("2")
    const tinyparse = await prisma.repository.findFirst({ where: { githubRepoId: 812345601 } })
    expect(tinyparse).toMatchObject({
      addedById: user.id,
      installationId: INSTALLATION_ID,
      defaultBranch: "main"
    })
    const kvcache = await prisma.repository.findUnique({ where: { id: existing.id } })
    expect(kvcache).toMatchObject({
      addedById: owner.id,
      githubRepoId: 812345602,
      installationId: INSTALLATION_ID,
      defaultBranch: "develop"
    })
    const entry = await prisma.auditLog.findFirst({ where: { action: "github.installation" } })
    expect(entry).toMatchObject({ actorId: user.id, entityId: String(INSTALLATION_ID) })
    expect(entry.after).toMatchObject({
      source: "callback",
      repositories: ["openfield/tinyparse", "openfield/kvcache"]
    })
  })

  it("ошибка GitHub при списке репозиториев не ломает возврат", async () => {
    const user = await createUser()
    const url = await handleCallback(
      { installation_id: INSTALLATION_ID, state: signInstallState(user.id) },
      {
        listRepos: async () => {
          throw new Error("GitHub недоступен")
        }
      }
    )
    expect(new URL(url).searchParams.get("installed")).toBe("0")
  })

  it("без ключа App (режим фикстур) список репозиториев пуст, вебхук всё равно привязывает", async () => {
    const user = await createUser()
    await sendWebhook("installation", webhookFixture("installation.created")).expect(200)
    const url = await handleCallback({
      installation_id: INSTALLATION_ID,
      setup_action: "update",
      state: signInstallState(user.id)
    })
    expect(new URL(url).searchParams.get("installed")).toBe("1")
  })
})
