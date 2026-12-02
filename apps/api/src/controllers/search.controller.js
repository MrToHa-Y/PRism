import { search as runSearch } from "../services/search.service.js"

export async function search(req, res) {
  res.json(await runSearch(req.user, req.valid.query.q))
}
