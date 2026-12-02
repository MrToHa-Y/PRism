export function toSkipTake({ page, limit }) {
  return { skip: (page - 1) * limit, take: limit }
}

export function buildMeta({ page, limit, total }) {
  return { page, limit, total, totalPages: Math.ceil(total / limit) }
}
