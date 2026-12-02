export const publicUserSelect = {
  id: true,
  email: true,
  name: true,
  role: true,
  githubLogin: true,
  createdAt: true
}

export function toPublicUser(user) {
  if (!user) {
    return null
  }
  const { id, email, name, role, githubLogin, createdAt } = user
  return { id, email, name, role, githubLogin, createdAt }
}
