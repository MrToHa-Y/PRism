# apps/api/src/metrics — метрики Prometheus

Prometheus — система мониторинга, которая раз в несколько секунд сама приходит на адрес `/metrics` и забирает текущие значения счётчиков в простом текстовом формате. По этим рядам строятся графики и тревоги: «выросла доля упавших анализов», «очередь копится», «GitHub отвечает 429». PRism отдаёт метрики через библиотеку `prom-client` (MIT).

## prometheus.js

### Реестр

`registry` — свой реестр метрик, а не глобальный реестр `prom-client`. Свой реестр можно обнулить в тестах (`resetMetrics()`) и не смешать с метриками других библиотек. `collectDefaultMetrics({ register: registry })` добавляет стандартные метрики процесса Node.js: CPU, память кучи, задержку event loop, число открытых дескрипторов.

### Метрики PRism

| Метрика                           | Тип       | Метки                       | Кто обновляет                                    |
| --------------------------------- | --------- | --------------------------- | ------------------------------------------------ |
| `http_request_duration_seconds`   | histogram | `method`, `route`, `status` | middleware `httpMetrics`                         |
| `prism_analyses_total`            | counter   | `verdict`, `trigger`        | `recordAnalysisFinished`                         |
| `prism_analysis_duration_seconds` | histogram | `trigger`                   | `recordAnalysisFinished`                         |
| `prism_queue_jobs`                | gauge     | `queue`, `state`            | функция `collect` при каждом опросе              |
| `prism_github_errors_total`       | counter   | `kind`                      | `recordGithubError` из живого клиента GitHub     |
| `prism_llm_requests_total`        | counter   | `status`                    | `recordLlmFinished`                              |
| `prism_webhooks_total`            | counter   | `result`                    | `recordWebhook` из `webhook.service.logDelivery` |

Типы:

- **counter** — только растёт (число анализов, ошибок). Prometheus сам считает скорость через `rate()`;
- **histogram** — раскладывает значения по корзинам (`le="0.5"`, `le="1"`...), чтобы считать перцентили: «95% анализов быстрее 2,4 с»;
- **gauge** — текущее значение, которое может и расти, и падать (задачи в очереди).

### Метки и «взрыв рядов»

Каждое уникальное сочетание меток — отдельный временной ряд в Prometheus. Поэтому в метки попадают только значения из короткого фиксированного набора. `routeLabel(req)` берёт **шаблон** маршрута `req.baseUrl + req.route.path` (`/api/analyses/:id`), а не адрес запроса (`/api/analyses/817`): иначе каждый id анализа создавал бы новый ряд. Запрос, не попавший ни в один маршрут, получает `route="unmatched"` — сканеры, перебирающие случайные адреса, не раздувают метрику.

### httpMetrics

```js
export function httpMetrics(req, res, next) {
  const end = metrics.httpDuration.startTimer()
  res.on("finish", () =>
    end({ method: req.method, route: routeLabel(req), status: res.statusCode })
  )
  next()
}
```

Таймер запускается до всех остальных middleware, а метки ставятся по событию `finish`: только тогда известны итоговый статус и найденный маршрут.

### Анализы и LLM

- `recordAnalysisFinished(analysis)` учитывает только анализ со статусом DONE и вердиктом: упавший анализ виден в `failedLastHour` статуса системы. Длительность — `durationMs / 1000`.
- `llmMetricStatus(analysis)` переводит `llmStatus` анализа в метку: DONE → `cached`, если мнение взято из кэша, иначе `done`; FAILED → `failed`; LIMITED → `limited`; PENDING и DISABLED → `null` (не считается).

Где вызываются:

- **без очереди** — в конце `runAnalysisPipeline` (если не передан `recordMetrics: false`);
- **с очередью** — в процессе API по событиям BullMQ (`src/queue/events.js`): анализ — по событию `completed` очереди `analysis`, мнение LLM — по событию очереди `llm`.

Воркер и сид передают `recordMetrics: false`. Воркер — отдельный процесс, его счётчики Prometheus не опрашивает; а если бы считали оба процесса, один анализ попал бы в метрики дважды. Мнение LLM в режиме очереди приходит позже анализа отдельной задачей, поэтому считается только по событию очереди `llm` — иначе гонка двух событий давала двойной учёт.

### Очереди

`prism_queue_jobs` — gauge с функцией `collect`: `prom-client` вызывает её при каждом запросе `/metrics`, она спрашивает у BullMQ `getJobCounts()` по трём очередям. Значения всегда свежие, и не нужен таймер, который бы их обновлял. Если очередь выключена или Redis недоступен, функция ничего не ставит; запрос к очередям ограничен 2 секундами, чтобы зависший Redis не повесил `/metrics`.

### GitHub и вебхуки

`recordGithubError(error)` вызывается живым клиентом GitHub при переводе ошибки Octokit в `HttpError`: 404 → `not_found`, `GITHUB_RATE_LIMITED` → `rate_limited`, `GITHUB_UNAVAILABLE` → `unavailable`. В режиме фикстур к GitHub не обращаются, и метрика остаётся пустой.

`recordWebhook(result)` — результат обработки доставки: `queued`, `duplicate`, `ignored`, `linked`, `unlinked`, `ping` и другие из журнала доставок.

### metricsHandler

Отдаёт `registry.metrics()` с `Content-Type` формата Prometheus. При `METRICS_ENABLED=false` — 404 `NOT_FOUND`. Маршрут смонтирован в `app.js` как `GET /metrics`, вне `/api`: на него не действует лимит запросов API, а Prometheus по умолчанию ищет именно этот путь. Авторизации нет — так принято для `/metrics`; в продакшене адрес закрывается на уровне сети или обратного прокси.

## Проверка вручную

```bash
curl -s http://localhost:3000/metrics | grep '^prism_'
```

Тесты — `tests/integration/system.test.js` (метрики HTTP, анализов, LLM, GitHub, вебхуков, флаг) и `tests/integration/queue.test.js` (метрики в режиме очереди на настоящем Redis).
