import { z } from "@prism/shared"
import { tracesFromContext } from "../../traces.js"

export default {
  code: "AGENT_TRACE",
  category: "traces",
  paramsSchema: z.object({}),
  defaultParams: {},
  evaluate(ctx) {
    const traces = tracesFromContext(ctx)
    if (traces.length === 0) {
      return { triggered: false }
    }
    return { triggered: true, strength: 1, evidence: traces.join("; ") }
  }
}
