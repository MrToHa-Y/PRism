import {
  githubCallbackQuery,
  installUrlResponse,
  webhookAccepted,
  webhookResult,
  z
} from "@prism/shared"
import { bearer, errors, json } from "../helpers.js"

const common = { tags: ["GitHub App"] }
const FLAG_OFF = "GitHub App выключен (FEATURE_DISABLED, GITHUB_APP=false)"

const webhookHeaders = z.object({
  "x-github-event": z.string().openapi({ example: "pull_request" }),
  "x-github-delivery": z.string().openapi({ example: "72d3162e-cc78-11e3-81ab-4c9367dc0958" }),
  "x-hub-signature-256": z.string().openapi({ example: "sha256=2f94a757…" })
})

export function registerGithubPaths(registry) {
  registry.registerPath({
    ...common,
    method: "get",
    path: "/api/github/install-url",
    summary: "Ссылка на установку GitHub App",
    description:
      "Возвращает адрес страницы установки приложения на GitHub. В адрес добавлен state — подписанный JWT на 10 минут с id пользователя: по нему callback узнает, кому привязать репозитории.",
    security: bearer,
    responses: {
      200: json("Ссылка на установку", installUrlResponse),
      ...errors({ 401: null, 404: FLAG_OFF })
    }
  })
  registry.registerPath({
    ...common,
    method: "get",
    path: "/api/github/callback",
    summary: "Возврат с GitHub после установки",
    description:
      "Сюда GitHub перенаправляет браузер после установки (Setup URL). Access-токена в запросе нет, пользователь определяется по state. Репозитории установки привязываются к пользователю, пишется аудит github.installation, затем 302 на APP_URL/app/repositories?installed=<число>. Неверный или истёкший state — 302 на ?install=error&code=INVALID_STATE; установка, ожидающая одобрения владельца организации, — ?install=requested.",
    request: { query: githubCallbackQuery },
    responses: {
      302: { description: "Редирект в кабинет, заголовок Location" },
      ...errors({ 400: "Некорректные параметры запроса (VALIDATION_ERROR)", 404: FLAG_OFF })
    }
  })
  registry.registerPath({
    ...common,
    method: "post",
    path: "/api/webhooks/github",
    summary: "Приём вебхуков GitHub",
    description:
      "Тело читается сырыми байтами, подпись X-Hub-Signature-256 (HMAC-SHA256 от тела с GITHUB_WEBHOOK_SECRET) проверяется до разбора JSON. Повтор доставки с тем же X-GitHub-Delivery в течение суток — 200 { duplicate: true }. События: pull_request (opened, reopened, synchronize, ready_for_review) — анализ ставится в очередь, 202 { analysisId }; неподключённый репозиторий, выключенный автоанализ, черновик или другое действие — 200 { ignored }; installation и installation_repositories привязывают и отвязывают репозитории; ping — 200 { pong: true }.",
    request: {
      headers: webhookHeaders,
      body: {
        content: {
          "application/json": { schema: z.record(z.string(), z.unknown()) }
        }
      }
    },
    responses: {
      202: json("PR поставлен в очередь анализа", webhookAccepted),
      200: json("Повтор, пропуск, установка или ping", webhookResult),
      ...errors({
        400: "Нет тела, заголовков события или JSON битый (VALIDATION_ERROR, INVALID_JSON)",
        401: "Подпись не совпадает (INVALID_SIGNATURE)",
        404: FLAG_OFF,
        503: "Очередь включена, но Redis недоступен (QUEUE_UNAVAILABLE); GitHub позволит переотправить"
      })
    }
  })
}
