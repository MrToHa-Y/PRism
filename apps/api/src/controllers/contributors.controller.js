import { getContributor } from "../services/contributor.service.js"

export async function getByLogin(req, res) {
  res.json(await getContributor(req.user, req.valid.params.login))
}
