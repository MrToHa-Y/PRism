export const publicUserSelect = {
  id: true,
  email: true,
  name: true,
  role: true,
  githubLogin: true,
  lastLoginAt: true,
  createdAt: true
}

export function toPublicUser(user) {
  if (!user) {
    return null
  }
  const { id, email, name, role, githubLogin, lastLoginAt, createdAt } = user
  return { id, email, name, role, githubLogin, lastLoginAt: lastLoginAt ?? null, createdAt }
}
