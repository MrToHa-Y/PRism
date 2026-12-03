# GitHub App для PRism: создание и живые вебхуки через smee

Инструкция для человека. Claude не создаёт приложение и не входит в аккаунты: все действия на github.com и smee.io выполняете вы. На всё уходит около 20 минут, сервер и домен не нужны.

## Как это устроено

```mermaid
flowchart LR
  gh["GitHub<br/>ваш репозиторий"] -->|вебхук| smee["smee.io<br/>канал"]
  smee -->|SSE| client["npm run webhooks<br/>(smee-client)"]
  client -->|POST| api["localhost:3000<br/>/api/webhooks/github"]
  browser["Браузер после установки"] -->|Setup URL| cb["localhost:3000<br/>/api/github/callback"]
  api -->|токен установки| ghapi["GitHub REST API"]
```

- GitHub не достучится до `localhost`, поэтому вебхуки идут через публичный канал smee.io. Скрипт `npm run webhooks` держит соединение с каналом и пересылает каждую доставку на локальный API с теми же заголовками, включая `X-Hub-Signature-256` и `X-GitHub-Delivery`. Тело smee-client собирает заново через `JSON.stringify`. GitHub шлёт компактный JSON, поэтому байты совпадают и подпись проходит.
- smee.io сразу отвечает GitHub `200`. Поэтому в **Recent Deliveries** на GitHub всегда видно, что доставка дошла до smee, но не видно ответа PRism. Настоящий ответ API показывают терминал с `npm run webhooks` (`POST http://localhost:3000/api/webhooks/github - 202`) и лог API (`Доставка вебхука GitHub`, поле `result`).
- Setup URL — это переход вашего браузера, а не запрос от GitHub, поэтому `http://localhost:3000` здесь работает.
- PRism ничего не блокирует: максимум — нейтральный Check Run со ссылкой на отчёт. Права на запись есть только у Checks.

## Что понадобится

- Аккаунт GitHub и репозиторий, где вы можете открыть пул-реквест. Подойдёт свой тестовый, например `<ваш-логин>/prism-playground` с одним README.
- Запущенные PostgreSQL и Redis (`npm run setup` уже выполнен) и рабочий `npm run dev`.
- Два окна терминала.

## Шаг 1. Канал smee.io

1. Откройте https://smee.io и нажмите **Start a new channel**.
2. Скопируйте адрес вида `https://smee.io/AbCdEf123456` — это **Webhook URL**. Вкладку не закрывайте: на ней будут видны все доставки.

Канал публичный: кто знает адрес, видит тела доставок. Для тестового репозитория это нормально; секрет из шага 2 не даёт подделать доставку.

## Шаг 2. Секрет вебхука

Сгенерируйте случайную строку (PowerShell или любой терминал с Node):

```powershell
node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
```

Сохраните её — это **Webhook secret**. Тот же секрет пойдёт в форму GitHub и в `apps/api/.env`.

## Шаг 3. Форма нового приложения

Откройте https://github.com/settings/apps/new (для организации: **Settings → Developer settings → GitHub Apps → New GitHub App** в настройках организации) и заполните поля:

| Поле формы | Значение |
|---|---|
| GitHub App name | `prism-<ваш-логин>` — имя должно быть уникальным на всём GitHub |
| Description | `PRism: находит признаки низкокачественных ИИ-пул-реквестов. Ничего не блокирует.` |
| Homepage URL | ссылка на репозиторий PRism или на ваш профиль |
| Identifying and authorizing users → Callback URL | оставить пустым |
| Expire user authorization tokens | не важно, можно оставить |
| Request user authorization (OAuth) during installation | **выключено** (иначе поле Setup URL станет недоступным) |
| Enable Device Flow | выключено |
| Post installation → Setup URL | `http://localhost:3000/api/github/callback` |
| Redirect on update | **включено** |
| Webhook → Active | включено |
| Webhook URL | адрес канала из шага 1, `https://smee.io/...` |
| Webhook secret | строка из шага 2 |
| SSL verification | Enable |

## Шаг 4. Права и события

**Repository permissions** (остальное — `No access`):

| Право | Уровень | Зачем |
|---|---|---|
| Metadata | Read-only | Обязательное, GitHub ставит само |
| Pull requests | Read-only | PR, файлы, коммиты |
| Contents | Read-only | Пути изменённых файлов |
| Checks | Read and write | Только для нейтрального Check Run; без него всё остальное работает |

**Organization permissions** и **Account permissions** — ничего.

**Subscribe to events:** отметьте **Pull request**. Галочка появляется после того, как выдано право Pull requests. События `installation` и `installation_repositories` GitHub присылает приложению всегда, отдельной галочки для них нет.

**Where can this GitHub App be installed?** — **Only on this account**.

Нажмите **Create GitHub App**.

## Шаг 5. App ID и slug

На странице приложения (**General**):

- **App ID** — число вверху страницы, например `1061234`;
- **slug** — последняя часть публичной ссылки приложения `https://github.com/apps/<slug>` (кнопка **Public page**). Обычно это имя в нижнем регистре через дефис: `prism-<ваш-логин>`.

## Шаг 6. Приватный ключ

1. Внизу страницы **General**, в разделе **Private keys**, нажмите **Generate a private key**. Браузер скачает файл `prism-<...>.<дата>.private-key.pem`.
2. Создайте папку `apps/api/secrets/` и положите туда файл под именем `github-app.pem`:

```powershell
New-Item -ItemType Directory -Force apps/api/secrets
Move-Item "$HOME\Downloads\prism-*.private-key.pem" apps/api/secrets/github-app.pem
```

Файлы `*.pem` и папка `secrets/` в `.gitignore`: ключ не попадёт в коммит. Никому его не пересылайте. Если ключ утёк — удалите его на той же странице и сгенерируйте новый.

## Шаг 7. Переменные в `apps/api/.env`

Откройте `apps/api/.env` сами (Claude этот файл не читает) и задайте:

```dotenv
GITHUB_MODE=live
GITHUB_APP=true
GITHUB_APP_ID=1061234
GITHUB_APP_SLUG=prism-ваш-логин
GITHUB_APP_PRIVATE_KEY_PATH=./secrets/github-app.pem
GITHUB_WEBHOOK_SECRET=строка-из-шага-2
SMEE_URL=https://smee.io/AbCdEf123456
CHECK_RUNS=true
APP_URL=http://localhost:5173
```

- `GITHUB_MODE=live` обязателен: в режиме `fixtures` API знает только шесть эталонных PR, и анализ реального PR завершится ошибкой.
- `GITHUB_TOKEN` не нужен: запросы к подключённым репозиториям идут с токеном установки приложения.
- `CHECK_RUNS=true` только разрешает Check Run; включается он ещё и отдельно для каждого репозитория (шаг 10).
- Путь к ключу считается от `apps/api`, потому что API запускается из этой папки.

При `GITHUB_APP=true` API проверяет при старте, что заданы ID, slug, секрет и файл ключа существует. Если чего-то нет, процесс завершится с понятным сообщением, какая переменная не так.

## Шаг 8. Запуск

Терминал 1 — API, воркер и веб, как обычно:

```powershell
npm run dev
```

Терминал 2 — пересылка вебхуков:

```powershell
npm run webhooks
```

Должно появиться `Пересылаю вебхуки: https://smee.io/... → http://localhost:3000/api/webhooks/github` и строка smee о подключении. Если API слушает другой порт, задайте `PORT` или полный `WEBHOOK_TARGET` в `apps/api/.env`.

## Шаг 9. Установка приложения на репозиторий

Установка должна пройти через PRism, чтобы репозитории привязались к вашему пользователю. Для этого нужна ссылка с подписанным `state`.

**Через веб-кабинет (проще всего).** Войдите на http://localhost:5173, откройте «Репозитории» и нажмите **Установить GitHub App**. Кнопка активна, только когда в `.env` стоит `GITHUB_APP=true` и API перезапущен. Кабинет сам запросит ссылку и откроет GitHub.

**Через API (PowerShell)** — если нужно без браузерного кабинета:

```powershell
$login = Invoke-RestMethod -Method Post http://localhost:3000/api/auth/login `
  -ContentType "application/json" `
  -Body '{"email":"maintainer@prism.local","password":"Demo12345!"}'
$auth = @{ Authorization = "Bearer $($login.accessToken)" }
(Invoke-RestMethod http://localhost:3000/api/github/install-url -Headers $auth).url
```

То же можно сделать в Swagger UI: http://localhost:3000/api/docs → `POST /auth/login` → **Authorize** → `GET /github/install-url`.

1. Если ссылку получили через API, откройте её в браузере в течение 10 минут (столько живёт `state`).
2. Выберите **Only select repositories** и ваш тестовый репозиторий, нажмите **Install**.
3. GitHub отправит вебхук `installation.created`: репозиторий появится в базе. Затем браузер перейдёт на `http://localhost:3000/api/github/callback?...`, API привяжет репозиторий к вашему пользователю и перенаправит на `http://localhost:5173/app/repositories?installed=1`: репозиторий появится в списке «Репозитории».

Если вы поставили приложение напрямую со страницы `https://github.com/apps/<slug>`, без `state`, callback вернёт `?install=error&code=INVALID_STATE`. Вебхук всё равно привяжет репозиторий, но без владельца: его анализы увидит только админ. Чтобы назначить владельца, откройте ссылку из `install-url` ещё раз и нажмите **Configure** → **Save**: GitHub снова перейдёт на Setup URL, уже со `state` (это и есть «Redirect on update»).

## Шаг 10. Проверка живого вебхука

Ответ PRism смотрите в терминале 2 (строка smee `POST ... - <код>`) и в терминале 1 (лог `Доставка вебхука GitHub` с полями `event`, `action`, `repo`, `result`, `status`). Колонка ответа в **Recent Deliveries** на GitHub показывает только ответ smee.io.

1. **ping.** GitHub шлёт `ping` сразу после создания приложения, обычно ещё до запуска `npm run webhooks`, а smee не хранит доставки для новых подключений. На странице приложения откройте **Advanced → Recent Deliveries**, выберите `ping` и нажмите **Redeliver**. В терминале 2 — `- 200`, в логе API — `event: "ping"`, `result: "ping"`.
2. **Пул-реквест.** В тестовом репозитории создайте ветку, поменяйте любой файл и откройте PR. В терминале 2 — `- 202`, в логе API — `event: "pull_request"`, `action: "opened"`, `result: "queued"`.
3. **Анализ.** Через несколько секунд анализ готов:

   ```powershell
   (Invoke-RestMethod "http://localhost:3000/api/analyses" -Headers $auth).data |
     Select-Object id, prKey, status, score, verdict, trigger -First 3
   ```

   У новой строки `trigger` равен `WEBHOOK`, `status` — `DONE`.
4. **Повтор доставки.** В **Recent Deliveries** откройте доставку `pull_request` и нажмите **Redeliver**. В терминале 2 — `- 200`, в логе API — `result: "duplicate"`: тот же `X-GitHub-Delivery` второй раз не обрабатывается, тело ответа `{"duplicate":true}`. Новый коммит в ту же ветку (`synchronize`) — это новая доставка и новый анализ.
5. **Подделка.** Подпись проверяется до разбора JSON. Запрос без верного секрета получает 401 `INVALID_SIGNATURE`, в логе API — `result: "invalid_signature"`:

   ```powershell
   try {
     Invoke-WebRequest -Method Post http://localhost:3000/api/webhooks/github `
       -ContentType "application/json" -UseBasicParsing `
       -Headers @{ "X-GitHub-Event" = "ping"; "X-GitHub-Delivery" = "fake-1"; "X-Hub-Signature-256" = "sha256=00" } `
       -Body '{"zen":"fake"}'
   } catch { $_.Exception.Response.StatusCode.value__ }
   ```

   Команда печатает `401` и в Windows PowerShell 5.1, и в PowerShell 7.
6. **Check Run (по желанию).** Включите его для репозитория:

   ```powershell
   $repo = (Invoke-RestMethod http://localhost:3000/api/repositories -Headers $auth).data[0]
   Invoke-RestMethod -Method Patch "http://localhost:3000/api/repositories/$($repo.id)" -Headers $auth `
     -ContentType "application/json" -Body '{"checkRunEnabled":true}'
   ```

   Добавьте коммит в PR. На вкладке **Checks** появится проверка **PRism** со статусом **Neutral**, скором, тремя главными сигналами и ссылкой на отчёт. PRism никогда не ставит `failure` и не закрывает PR.

## Если что-то не так

| Симптом | Причина и решение |
|---|---|
| В терминале 2 `- 401`, в логе `invalid_signature` | Секрет в форме приложения и `GITHUB_WEBHOOK_SECRET` различаются. Задайте одинаковые (**General → Webhook secret → Edit**) и перезапустите API |
| В терминале 2 `- 404` | `GITHUB_APP=false` или API не перезапущен после правки `.env` |
| В терминале 2 ошибка `fetch failed` | API не запущен или слушает не порт 3000 (задайте `PORT` или `WEBHOOK_TARGET`) |
| В терминале 2 тишина, хотя на странице канала smee доставка есть | Не запущен `npm run webhooks`, или `SMEE_URL` не совпадает с Webhook URL приложения. Запустите и нажмите **Redeliver** |
| `result: "ignored"`, ответ `{"ignored":"repository_not_connected"}` | Приложение поставлено до запуска API, и `installation.created` потерялась. Нажмите **Redeliver** у этой доставки или пройдите шаг 9 ещё раз |
| `{"ignored":"auto_analyze_disabled"}` | Автоанализ выключен в настройках репозитория (`PATCH /api/repositories/:id`, `autoAnalyze: true`) |
| `{"ignored":"draft"}` | PR открыт как черновик. Анализ запустится по **Ready for review** |
| В терминале 2 `- 503` (`QUEUE_UNAVAILABLE`) | `QUEUE_ENABLED=true`, но Redis не запущен. Поднимите Docker, затем **Redeliver** — доставка не помечается обработанной |
| Анализ `FAILED` | Чаще всего остался `GITHUB_MODE=fixtures`: в этом режиме API знает только эталонные PR. Код ошибки — в поле `errorCode` анализа |
| API не стартует: «Файл ключа не найден» | Ключ не в `apps/api/secrets/github-app.pem` или путь в `GITHUB_APP_PRIVATE_KEY_PATH` другой |
| Только через smee отдельная доставка получает `401`, хотя остальные проходят | smee-client пересобирает тело через `JSON.stringify`. Если GitHub сериализовал какой-то символ иначе, байты разойдутся. На сервере без smee этого нет. Проверьте ту же доставку через **Redeliver** |
| Callback перенаправил на `?install=error&code=INVALID_STATE` | Ссылка старше 10 минут или установка шла не по ссылке из `install-url`. Получите новую ссылку |
| Check Run не появился | Нужны `CHECK_RUNS=true`, `checkRunEnabled: true` у репозитория и право Checks: write. Если право добавлено после установки, владелец должен принять новые права в **Settings → Applications** |

Журнал последних 50 доставок хранится в Redis-списке `webhooks:recent` (без Redis — в памяти процесса). Его покажет страница «Система» в веб-кабинете.

## На сервере

С сервером smee не нужен: Webhook URL — `https://<домен>/api/webhooks/github`, Setup URL — `https://<домен>/api/github/callback`, `APP_URL=https://<домен>`. Ключ и `.env.prod` лежат на сервере вне репозитория.

## Как удалить

**Settings → Applications → Installed GitHub Apps → Configure → Uninstall** снимает установку: придёт `installation.deleted`, у репозиториев обнулится `installationId` и выключится автоанализ, готовые анализы останутся. Само приложение удаляется в **Developer settings → GitHub Apps → \<имя> → Advanced → Delete GitHub App**.
