import { z } from "zod"
import { extendZodWithOpenApi } from "@asteasolutions/zod-to-openapi"

z.config(z.locales.ru())
extendZodWithOpenApi(z)

export { z }
