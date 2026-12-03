# infra — запуск в контейнерах, прод и CI

Здесь всё, что нужно, чтобы PRism запускался не из исходников, а из Docker-образов: на защите (демо), на сервере (необязательно) и в CI.

## Файлы

| Файл                        | Зачем                                                                                                                               |
| --------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| `docker-compose.dev.yml`    | PostgreSQL 17 (порт 5433) и Redis 7 (6379) для разработки. API, воркер и веб в разработке запускаются из исходников (`npm run dev`) |
| `postgres/init-test-db.sql` | При первом старте dev-базы создаёт `prism_test` для интеграционных тестов                                                           |
| `docker-compose.demo.yml`   | Всё приложение в контейнерах для защиты: http://localhost:8080 без интернета                                                        |
| `docker-compose.prod.yml`   | **Необязательный.** Продакшен на VPS: те же сервисы плюс Caddy с HTTPS                                                              |
| `caddy/Caddyfile`           | Для прода: HTTPS для `{$DOMAIN}`, `/api/*` → api, остальное — статика веба                                                          |
| `.env.prod.example`         | Образец `.env.prod` для сервера. Настоящий `.env.prod` лежит только на сервере и в git не попадает                                  |
| `scripts/deploy.sh`         | На сервере: скачать образы, применить миграции, перезапустить, проверить                                                            |
| `scripts/smoke.sh`          | Проверка живого адреса: `/api/ready` и `/api/rules` должны ответить 200                                                             |
| `scripts/backup.sh`         | `pg_dump` в `infra/backups/prism-YYYY-MM-DD.sql.gz`, хранит 7 последних копий                                                       |

Dockerfile лежат рядом с кодом: `apps/api/Dockerfile` и `apps/web/Dockerfile`, конфиг nginx — `apps/web/nginx.conf`. Контекст сборки — корень репозитория: это монорепозиторий npm workspaces, и API и вебу нужен общий пакет `packages/shared` и общий `package-lock.json`. Поэтому файл исключений — корневой `.dockerignore`: он не пускает в образ `node_modules`, `.env`, ключи `*.pem`, тесты, `docs` и результаты сборки.

## Образ API (`apps/api/Dockerfile`)

Один Dockerfile, пять стадий:

1. **base** — `node:24-slim` и `openssl` (Prisma нужна библиотека OpenSSL), копируются только `package.json` всех пакетов и `package-lock.json`. Пока они не меняются, Docker берёт следующий слой из кэша и не ставит зависимости заново.
2. **deps** — `npm ci` только для `@prism/api` и `@prism/shared`, со всеми зависимостями, включая CLI `prisma`.
3. **build** — копируется код, `prisma generate` создаёт клиент базы под Linux внутри контейнера. Клиент, сгенерированный на Windows, в Linux-образе не работает — поэтому генерация именно здесь.
4. **migrate** — наследует build, запускается под пользователем `node` и выполняет `prisma migrate deploy && prisma db seed`. Это одноразовый контейнер: применил миграции, заполнил базу и завершился.
5. **runtime** — чистый `base` с `npm ci --omit=dev`: без vitest, prisma CLI и других инструментов разработки. Из стадии build копируется только сгенерированный клиент `node_modules/.prisma`. Работает под непривилегированным пользователем `node`. `HEALTHCHECK` раз в 10 с спрашивает `GET /api/health` встроенным в Node `fetch` — curl в образ ставить не нужно.

API и воркер — **один образ** с разными командами: `node src/server.js` и `node src/worker.js`. У воркера нет HTTP, поэтому в compose его проверка здоровья выключена.

## Образ веба (`apps/web/Dockerfile`)

1. **build** — `npm ci` для `@prism/web` и `@prism/shared`, `vite build` → статика в `apps/web/dist`.
2. **runtime** (для демо) — `nginx:stable-alpine` с `nginx.conf` на порту 8080.
3. **caddy** (для прода) — `caddy:2-alpine` с той же статикой в `/srv/web` и `Caddyfile`.

Docker собирает только стадии, нужные для выбранной цели: демо не скачивает образ Caddy, прод — nginx.

### nginx.conf

- `location /` — `try_files $uri $uri/ /index.html`: любой путь React Router (`/app/analyses/5`) отдаёт `index.html`, а маршрутизацию делает браузер. `Cache-Control: no-cache`, чтобы после пересборки браузер сразу получил новый `index.html`.
- `location /assets/` — файлы с хешем в имени, кэш на год с `immutable`.
- `location /api/` — прокси на `api:3000`. `proxy_buffering off` и `proxy_read_timeout 1h` нужны для SSE: без них nginx копил бы события в буфере, и живой статус анализа приходил бы пачкой в конце. `X-Forwarded-For` и `X-Forwarded-Proto` передают API настоящий адрес клиента (в API включён `TRUST_PROXY`, иначе лимиты запросов считали бы всех пользователей одним адресом nginx).
- `location = /metrics` — 403, как в Caddyfile: метрики не должны быть видны снаружи.
- `location = /healthz` — ответ 200 для проверки здоровья контейнера.

## Демо (`docker-compose.demo.yml`)

Порядок старта задаётся `depends_on` с условиями:

```text
postgres (healthy) ─┐
redis (healthy) ────┼─> migrate (завершился с кодом 0) ─┬─> api (healthy) ─> web :8080
                    │                                   └─> worker
```

- `migrate` применяет миграции и запускает сид: 2 пользователя, 20 правил и 6 эталонных PR для публичных страниц. Кабинет начинается с нуля. С флагом `npm run demo -- --history` (`PRISM_DEMO_HISTORY=true`) сид добавляет 3 демо-репозитория и историю анализов за 60 дней. Сид идемпотентен: повторный `npm run demo` не дублирует данные.
- Наружу открыт только порт 8080 у nginx. PostgreSQL и Redis доступны лишь внутри сети compose, поэтому демо не конфликтует с dev-контейнерами на 5433 и 6379 и с `npm run dev` на 3000 и 5173.
- Режим без интернета: `GITHUB_MODE=fixtures` (PR читаются из `apps/api/fixtures/github`), `LLM_PROVIDER=cached` (мнения LLM — из `fixtures/llm`), `GITHUB_APP=false`. Интернет нужен только при первой сборке — скачать базовые образы и npm-пакеты.
- `DEMO_MODE=true` включает кнопку «Войти как демо-мейнтейнер».
- `JWT_SECRET` не хранится в репозитории: `scripts/demo.js` при первом запуске создаёт `infra/.env.demo` со случайным секретом (файл в `.gitignore`) и передаёт его в compose через `--env-file`.
- `NODE_ENV=production`: короткие JSON-логи, cookie с флагом `Secure`. Chrome и Firefox принимают `Secure`-cookie на `http://localhost`, поэтому вход и обновление сессии работают и без HTTPS. Safari такие cookie на `http://localhost` не сохраняет — там после перезагрузки страницы нужно войти снова.

### Команды

| Команда                                                   | Что делает                                                                                                                |
| --------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| `npm run demo`                                            | Сборка образов и запуск, ожидание готовности всех сервисов (`up --build -d --wait`), затем печать адреса и демо-аккаунтов |
| `npm run demo -- --public-url https://…trycloudflare.com` | То же и разрешение входа с публичного адреса туннеля (см. «Показ по ссылке»)                                              |
| `npm run demo -- --history`                               | То же и демо-история за 60 дней для дашборда и трендов                                                                    |
| `node scripts/demo.js logs`                               | Логи всех контейнеров                                                                                                     |
| `npm run demo:down`                                       | Остановка и удаление контейнеров и томов: следующий запуск начнётся с чистой базы                                         |

## Показ по ссылке (Cloudflare Quick Tunnel)

Quick Tunnel даёт временный адрес `https://<слова>.trycloudflare.com` к порту на вашем компьютере, без аккаунта и домена. Пока ноутбук и команда работают, демо открывается с любого устройства.

1. `npm run demo` — демо на http://localhost:8080.
2. Установить `cloudflared` с официального сайта Cloudflare и запустить `cloudflared tunnel --url http://localhost:8080`. В выводе появится адрес `https://….trycloudflare.com`.
3. `npm run demo -- --public-url https://….trycloudflare.com` — API пересоздаётся с этим адресом в `CORS_ORIGIN`. Без этого шага страницы откроются, но обновление сессии (`POST /api/auth/refresh`) ответит 403 `BAD_ORIGIN`: защита от CSRF пропускает запросы только с разрешённых адресов.

Адрес меняется при каждом запуске `cloudflared` — шаг 3 повторяется. Через туннель видно ровно то же, что на `localhost:8080`; `/metrics` закрыт.

## Продакшен (необязательно)

Для курсовой сервер не нужен, но файлы готовы:

1. На VPS: Docker, `git clone`, `infra/.env.prod` по образцу `.env.prod.example` (свой `JWT_SECRET`, пароль базы, домен), при необходимости ключ GitHub App в `infra/secrets/github-app.pem`. Брандмауэр открывает только 22, 80, 443.
2. В репозитории на GitHub — секреты `DEPLOY_HOST`, `DEPLOY_USER`, `DEPLOY_KEY`, `DEPLOY_DOMAIN`.
3. Actions → Deploy → Run workflow. Workflow собирает три образа (`prism-api`, `prism-api:<tag>-migrate`, `prism-web` с Caddy), публикует их в GHCR, по SSH запускает `deploy.sh <tag>` и проверяет адрес `smoke.sh`.

Отличия от демо: Caddy сам получает сертификат Let's Encrypt; `migrate` запускает не полный сид, а `scripts/seed-rules.js` — только 20 правил, без демо-пользователей с известными паролями. Правила записываются через `upsert`: веса, изменённые в админке, при повторном деплое сохраняются. Redis пишет журнал `appendonly`, поэтому задачи очереди переживают перезапуск. `backup.sh` запускается cron раз в сутки.

Если секреты деплоя не заданы, workflow завершается с пометкой «Nothing to deploy» и не падает.
