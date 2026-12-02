import { z } from "@prism/shared"

export default {
  code: "BRANCH_FROM_DEFAULT",
  category: "branch",
  paramsSchema: z.object({ branches: z.array(z.string().trim().min(1).max(100)).max(20) }),
  defaultParams: { branches: ["main", "master", "develop"] },
  evaluate(ctx, params) {
    const { headRef, headRepoFullName } = ctx.pr
    const fullName = ctx.repository.fullName.toLowerCase()
    const fromFork = Boolean(headRepoFullName) && headRepoFullName.toLowerCase() !== fullName
    if (!fromFork || !headRef) {
      return { triggered: false }
    }
    const ref = headRef.toLowerCase()
    const listed = params.branches.some((branch) => branch.toLowerCase() === ref)
    const isDefault = ref === ctx.repository.defaultBranch?.toLowerCase()
    if (!listed && !isDefault) {
      return { triggered: false }
    }
    return { triggered: true, strength: 1, evidence: `Ветка источника: ${headRef}` }
  }
}
