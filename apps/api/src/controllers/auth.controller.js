import * as authService from "../services/auth.service.js"
import * as tokenService from "../services/token.service.js"
import { clearRefreshCookie, REFRESH_COOKIE, setRefreshCookie } from "../utils/cookies.js"

function sessionMeta(req) {
  return { userAgent: req.get("user-agent") ?? null, ip: req.ip ?? null, requestId: req.id }
}

function refreshCookie(req) {
  return req.cookies?.[REFRESH_COOKIE] ?? null
}

function sendSession(res, { user, accessToken, expiresIn, refresh }) {
  if (refresh) {
    setRefreshCookie(res, refresh.token, refresh.expiresAt)
  }
  res.json({ accessToken, tokenType: "Bearer", expiresIn, user })
}

export async function register(req, res) {
  const user = await authService.register(req.valid.body)
  res.status(201).json(user)
}

export async function login(req, res) {
  sendSession(res, await authService.login(req.valid.body, sessionMeta(req)))
}

export async function demoLogin(req, res) {
  sendSession(res, await authService.demoLogin(sessionMeta(req)))
}

export async function me(req, res) {
  res.json(await authService.getMe(req.user.id))
}

export async function refresh(req, res) {
  let rotated
  try {
    rotated = await tokenService.rotateRefreshToken(refreshCookie(req), sessionMeta(req))
  } catch (error) {
    if (error.clearCookie) {
      clearRefreshCookie(res)
    }
    throw error
  }
  sendSession(res, await authService.refreshSession(rotated))
}

export async function logout(req, res) {
  const record = await tokenService.findByToken(refreshCookie(req))
  if (record) {
    await tokenService.revokeFamily(record.familyId)
  }
  clearRefreshCookie(res)
  res.status(204).end()
}

export async function logoutAll(req, res) {
  await authService.logoutAll(req.user.id, { requestId: req.id })
  clearRefreshCookie(res)
  res.status(204).end()
}

export async function listSessions(req, res) {
  const current = await tokenService.currentFamilyId(refreshCookie(req), req.user.id)
  res.json(await tokenService.listSessions(req.user.id, current))
}

export async function revokeSession(req, res) {
  const { familyId } = req.valid.params
  await tokenService.revokeSession(req.user.id, familyId)
  const current = await tokenService.currentFamilyId(refreshCookie(req), req.user.id)
  if (current === familyId) {
    clearRefreshCookie(res)
  }
  res.status(204).end()
}

export async function changePassword(req, res) {
  const currentFamilyId = await tokenService.currentFamilyId(refreshCookie(req), req.user.id)
  await authService.changePassword(req.user.id, req.valid.body, {
    currentFamilyId,
    requestId: req.id
  })
  res.status(204).end()
}
