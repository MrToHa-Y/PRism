import * as authService from "../services/auth.service.js"

export async function register(req, res) {
  const user = await authService.register(req.valid.body)
  res.status(201).json(user)
}

export async function login(req, res) {
  const { user, accessToken, expiresIn } = await authService.login(req.valid.body)
  res.json({ accessToken, tokenType: "Bearer", expiresIn, user })
}

export async function demoLogin(_req, res) {
  const { user, accessToken, expiresIn } = await authService.demoLogin()
  res.json({ accessToken, tokenType: "Bearer", expiresIn, user })
}

export async function me(req, res) {
  res.json(await authService.getMe(req.user.id))
}

export async function changePassword(req, res) {
  await authService.changePassword(req.user.id, req.valid.body)
  res.status(204).end()
}
