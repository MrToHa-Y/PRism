import bcrypt from "bcryptjs"

export const DEMO_USERS = {
  admin: {
    email: "admin@prism.local",
    password: "Admin12345!",
    name: "Admin",
    role: "ADMIN",
    githubLogin: "mrtoha"
  },
  maintainer: {
    email: "maintainer@prism.local",
    password: "Demo12345!",
    name: "Demo Maintainer",
    role: "USER",
    githubLogin: null
  }
}

function bcryptCost() {
  const cost = Number(process.env.BCRYPT_COST)
  return Number.isInteger(cost) && cost >= 4 ? cost : 12
}

async function upsertUser(prisma, { password, ...data }) {
  const existing = await prisma.user.findUnique({ where: { email: data.email } })
  if (existing) {
    return existing
  }
  const passwordHash = await bcrypt.hash(password, bcryptCost())
  return prisma.user.create({ data: { ...data, passwordHash } })
}

export async function seedUsers(prisma) {
  const admin = await upsertUser(prisma, DEMO_USERS.admin)
  const maintainer = await upsertUser(prisma, DEMO_USERS.maintainer)
  return { admin, maintainer }
}
