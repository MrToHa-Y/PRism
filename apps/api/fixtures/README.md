# fixtures — данные для режима без сети

## github/

Шесть эталонных пул-реквестов (таблица 3.17.1 технического задания). Все репозитории, логины и тексты вымышлены. Каждая папка содержит восемь JSON-файлов в формате ответов REST API GitHub — ровно в том виде, в каком их вернул бы живой клиент (см. `src/integrations/github/README.md`).

`index.json`:

- `capturedAt` — «момент записи» `2026-12-02T10:00:00Z`; от него считаются возраст аккаунтов и окно «последние 24 часа»;
- `pulls` — ключ PR → папка;
- `repositories` — описания двух демо-репозиториев.

| Папка | PR | Автор | Что показывает | Ожидаемый вердикт |
|---|---|---|---|---|
| `pr-01-human-fix` | `openfield/tinyparse#412` | `mkozlov`, аккаунту 6 лет | Небольшое исправление человеком: 3 файла кода, без тестов, без ссылки на issue | CLEAN, 8 |
| `pr-02-human-feature` | `openfield/tinyparse#418` | `lena-dev`, 4 года, первый вклад | Большая фича: 20 файлов, 1200 строк, описание 2520 символов | CLEAN, 14 |
| `pr-03-ai-assisted` | `openfield/tinyparse#421` | `tchen`, 2 года | Работа с помощью ИИ: 4 шаблонные фразы, описание больше 5000 символов, 52% комментариев, коммит с `Co-authored-by: Copilot` | REVIEW, 41 |
| `pr-04-slop-readme` | `openfield/tinyparse#425` | `quantum-dev-7731`, 21 день | Косметика README: 24 PR за сутки, смержено 4 из 30, 9 эмодзи, 31 форк и пустой профиль | SLOP, 66 |
| `pr-05-phantom-fix` | `openfield/tinyparse#427` | `code-helper-2026`, 14 дней | «Исправление утечки памяти», которое добавляет только комментарии (52%); ветка `main` из форка | SLOP, 78 |
| `pr-06-suspicious-ci` | `openfield/kvcache#88` | `build-bot-x`, 9 дней | Обращение к ИИ-ревьюеру в HTML-комментарии, правка CI-workflow и `package.json` | SLOP, 72 |

Числа в фикстурах подобраны так, чтобы правила из фазы 6 давали ровно эти баллы. Например, в PR #418 описание длиной ровно 2520 символов: правило `DESC_VERBOSE` даёт `8 × 2520 / 5000 = 4.03 → 4`. В PR #427 добавлено 25 строк кода, из них 13 — комментарии, отсюда 52%. Поэтому при правке фикстур нужно перезапускать тесты: `tests/unit/github-client.test.js` проверяет ключевые числа.

## llm/

`cached-opinions.json` — сохранённые ответы LLM для демо без интернета и для тестов. Ключ — `headSha` пул-реквеста, значение — `{ prKey, claimsMatchDiff, confidence, reasons[] }`. Для #421 (`confidence: 0.53` → 8 баллов) и #427 (`0.33` → 5 баллов) LLM отвечает, что описание не соответствует диффу; для остальных четырёх — что соответствует. Эти ответы не получены от настоящей модели: они составлены вручную под таблицу 3.17.1, чтобы тесты не тратили бесплатный лимит Gemini.

## webhooks/

Тела вебхуков GitHub App в том виде, в каком их присылает GitHub: компактный JSON, поля события, `repository`, `installation`, `sender`. Используются в `tests/integration/webhooks.test.js` и `github-install.test.js`; подпись тесты считают сами (`tests/helpers/webhooks.js`), поэтому файлы можно править без пересчёта.

| Файл | Событие | Что внутри |
|---|---|---|
| `pull_request.opened.json` | `pull_request`, `opened` | PR `openfield/tinyparse#421` из `github/pr-03-ai-assisted`: тот же `head.sha`, автор и описание. Поэтому анализ по вебхуку в режиме фикстур даёт ровно REVIEW, 41 |
| `pull_request.synchronize.json` | `pull_request`, `synchronize` | PR #425 из `pr-04-slop-readme`, с полями `before` и `after` |
| `installation.created.json` | `installation`, `created` | Установка `58123401` на аккаунт `openfield` с доступом к `tinyparse`, права и события как в `docs/github-app.md` |
| `installation_repositories.added.json` | `installation_repositories`, `added` | Добавлен `openfield/kvcache` |
| `installation_repositories.removed.json` | `installation_repositories`, `removed` | Убран `openfield/kvcache` |
| `installation.deleted.json` | `installation`, `deleted` | Установка удалена |

Id репозиториев (`812345601`, `812345602`) совпадают с `github/index.json`, поэтому вебхук находит репозиторий так же, как реальный, — по `githubRepoId`. Файлы собраны из `github/*/pull.json`, а не записаны с GitHub: репозитории вымышленные.
