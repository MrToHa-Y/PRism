import * as userService from "../services/user.service.js"

export async function list(req, res) {
  res.json(await userService.listUsers(req.valid.query))
}

export async function updateRole(req, res) {
  res.json(
    await userService.updateRole(req.user, req.valid.params.id, req.valid.body.role, {
      requestId: req.id
    })
  )
}

export async function updateMe(req, res) {
  res.json(await userService.updateProfile(req.user.id, req.valid.body))
}
