export const qk = {
  config: () => ["config"],
  auth: {
    me: () => ["auth", "me"],
    sessions: () => ["auth", "sessions"]
  },
  users: {
    all: () => ["users"],
    list: (filters = {}) => ["users", "list", filters]
  },
  analyses: {
    all: () => ["analyses"],
    list: (filters = {}) => ["analyses", "list", filters],
    detail: (id) => ["analyses", "detail", Number(id)],
    history: (id) => ["analyses", "history", Number(id)],
    comment: (id, tone) => ["analyses", "comment", Number(id), tone]
  },
  repositories: {
    all: () => ["repositories"],
    list: (filters = {}) => ["repositories", "list", filters],
    detail: (id) => ["repositories", "detail", Number(id)]
  },
  rules: {
    all: () => ["rules"],
    list: (params = {}) => ["rules", "list", params],
    detail: (id) => ["rules", "detail", Number(id)]
  },
  trust: {
    all: () => ["trust"],
    list: (filters = {}) => ["trust", "list", filters]
  },
  stats: {
    all: () => ["stats"],
    overview: (params = {}) => ["stats", "overview", params],
    trends: (params = {}) => ["stats", "trends", params],
    rules: () => ["stats", "rules"]
  },
  contributors: {
    detail: (login) => ["contributors", String(login).toLowerCase()]
  },
  search: (q) => ["search", q],
  audit: {
    list: (filters = {}) => ["audit", "list", filters]
  },
  system: {
    status: () => ["system", "status"]
  },
  demo: {
    list: () => ["demo", "list"],
    detail: (id) => ["demo", "detail", Number(id)]
  }
}
