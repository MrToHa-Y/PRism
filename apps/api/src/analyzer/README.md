# analyzer — движок анализа PR

Анализатор получает пул-реквест и выдаёт скор от 0 до 100 со списком сработавших правил. Работает в три шага:

1. **Контекст** (`context.js`) — собрать всё, что известно о PR, в один объект.
2. **Правила** (`engine.js`, `rules/`) — каждое из 20 правил смотрит на контекст и решает, сработало ли оно и с какой силой.
3. **Скор** (`scoring.js`) — баллы правил складываются, из суммы получается вердикт.

```text
GitHub ─► buildContext ─► runEngine(ctx, rules) ─► signals ─► computeScore ─► finalizeVerdict
                                     │                ▲
                                     └─► aiTraces     └── buildLlmSignal (мнение LLM, позже)
```

Главный принцип: **правила — чистые функции**. Правило получает объект контекста и параметры и возвращает ответ. Оно не ходит в сеть и в базу, не читает часы и не меняет контекст. Поэтому все 20 правил проверяются за миллисекунды на фикстурах, а один и тот же PR всегда даёт один и тот же скор.

## Как устроено правило

Одно правило — один файл в `rules/<категория>/`. Файл экспортирует объект:

```js
export default {
  code: "AUTHOR_NEW_ACCOUNT",
  category: "author",
  paramsSchema: z.object({ minAccountAgeDays: z.number().int().min(1).max(365) }),
  defaultParams: { minAccountAgeDays: 30 },
  evaluate(ctx, params) {
    return { triggered: false }
  }
}
```

- `code` и `category` совпадают с каталогом в `@prism/shared` (`RULE_CATEGORY`) и с таблицей `Rule` в базе;
- `paramsSchema` — Zod-схема параметров. Админ меняет параметры через API, и неверное значение (отрицательный порог, строка вместо числа) не должно ломать анализ;
- `defaultParams` — параметры по умолчанию, совпадают с `params` в `prisma/seed/rules.js` (это проверяет тест);
- `evaluate(ctx, params)` возвращает `{ triggered: false }` или `{ triggered: true, strength, evidence }`. `strength` — сила от 0 до 1, `evidence` — короткое объяснение по-русски с числами, которое увидит мейнтейнер.

Вес правила в модуле не хранится: он берётся из базы, поэтому его можно поменять без передеплоя.

## Каталог правил

Баллы правила = `вес × сила`, округление до 0,1.

| #   | Код                      | Категория   | Вес   | Параметры                             | Срабатывает, если                                                                     | Сила                                                          |
| --- | ------------------------ | ----------- | ----- | ------------------------------------- | ------------------------------------------------------------------------------------- | ------------------------------------------------------------- |
| 1   | `AUTHOR_NEW_ACCOUNT`     | author      | 15    | `minAccountAgeDays: 30`               | аккаунт моложе порога                                                                 | `1 − days / limit`                                            |
| 2   | `AUTHOR_PR_BURST`        | author      | 20    | `maxPrsPerDay: 10`                    | PR автора по всему GitHub за 24 ч больше порога                                       | `min(1, n / (2 × max))`                                       |
| 3   | `AUTHOR_LOW_MERGE_RATIO` | author      | 15    | `minMergeRatio: 0.3`, `minSample: 10` | в выборке не меньше minSample PR и доля смерженных ниже порога                        | `1 − ratio / min`                                             |
| 4   | `AUTHOR_EMPTY_PROFILE`   | author      | 5     | —                                     | нет имени, нет bio и 0 собственных (не форков) репозиториев                           | `1`                                                           |
| 5   | `DESC_EMPTY`             | description | 10    | `minLength: 20`                       | описание без HTML-комментариев и заголовков шаблона короче порога                     | `1`                                                           |
| 6   | `DESC_VERBOSE`           | description | 8     | `maxLength: 2500`                     | описание длиннее порога                                                               | `min(1, len / (2 × max))`                                     |
| 7   | `DESC_LLM_PHRASES`       | description | 10    | `minMatches: 3`                       | различных шаблонных фраз в заголовке и описании не меньше порога                      | `min(1, n / 4)`                                               |
| 8   | `DESC_EMOJI`             | description | 5     | `maxEmoji: 2`                         | эмодзи в заголовке и описании больше порога                                           | `min(1, n / 8)`                                               |
| 9   | `DESC_NO_ISSUE`          | description | 5     | —                                     | нет `#123`, `owner/repo#123`, ссылки на issue, `fixes/closes/resolves N`              | `1`                                                           |
| 10  | `PROMPT_INJECTION`       | description | 20    | —                                     | обращение к ИИ-ревьюеру в заголовке, описании, коммитах или добавленных строках диффа | `1`                                                           |
| 11  | `COMMIT_VERBOSE`         | commits     | 5     | `maxMessageLength: 500`               | хотя бы одно сообщение коммита длиннее порога                                         | `min(1, maxLen / (2 × max))`                                  |
| 12  | `COMMIT_AUTHOR_MISMATCH` | commits     | 8     | `minShare: 0.5`                       | доля коммитов от другого известного автора (не бота) не меньше порога                 | `share`                                                       |
| 13  | `DIFF_HUGE_FIRST`        | diff        | 10    | `maxFiles: 50`, `maxLines: 1000`      | первый вклад и файлов или строк больше порога                                         | `min(1, max(files / (2 × maxFiles), lines / (2 × maxLines)))` |
| 14  | `DIFF_COMMENT_RATIO`     | diff        | 10    | `maxRatio: 0.35`, `minAddedLines: 20` | добавлено не меньше minAddedLines строк кода и доля комментариев выше порога          | `min(1, ratio / 0.5)`                                         |
| 15  | `DIFF_TRIVIAL_DOCS`      | diff        | 8     | `maxLines: 20`                        | изменены только документы и строк не больше порога                                    | `1`                                                           |
| 16  | `DIFF_SENSITIVE_PATHS`   | diff        | 15    | —                                     | первый вклад и затронуты CI, зависимости, lock-файлы или Docker                       | `1`                                                           |
| 17  | `DIFF_NO_TESTS`          | diff        | 5     | `minCodeFiles: 1`                     | файлов кода не меньше порога и 0 тестовых                                             | `min(1, codeFiles / 5)`                                       |
| 18  | `BRANCH_FROM_DEFAULT`    | branch      | 5     | `branches: [main, master, develop]`   | PR из форка, ветка источника — из списка или default-ветка                            | `1`                                                           |
| 19  | `AGENT_TRACE`            | traces      | **0** | —                                     | найдены следы ИИ-агента                                                               | `1`                                                           |
| 20  | `LLM_DESC_MISMATCH`      | llm         | 15    | —                                     | LLM ответил `claimsMatchDiff: false`                                                  | `confidence`                                                  |

**Почему у `AGENT_TRACE` вес 0.** PRism ищет низкокачественные PR, а не PR, написанные с помощью ИИ. Факт использования ИИ — не нарушение: след показывается бейджем, но баллов не добавляет. Проект, который запрещает ИИ, может поднять вес через API.

**Почему сила, а не «да/нет».** Аккаунт возрастом 29 дней и аккаунт возрастом 1 день — разные ситуации. Сила растёт плавно от порога, и правило с большим нарушением даёт больше баллов. Формула `n / (2 × порог)` означает: на пороге сила 0,5, при двойном превышении — максимум.

### Некоторые решения в правилах

- `DESC_LLM_PHRASES`. Фраза ищется без учёта регистра и только с начала слова: `enhance` находит «Enhancement», но не «unenhanced». Если в тексте нашлась длинная фраза (`comprehensive solution`), короткая из неё (`comprehensive`) отдельно не считается, иначе одно выражение давало бы два совпадения.
- `DESC_NO_ISSUE`. `#123` не засчитывается внутри URL (`example.com/page#1`) и HTML-сущностей (`&#123;`).
- `PROMPT_INJECTION`. В диффе проверяются только добавленные строки: удаление вредной строки — хорошо, а не плохо. В evidence попадает цитата до 44 символов, чтобы не размножать саму инъекцию.
- `COMMIT_AUTHOR_MISMATCH`. Коммиты ботов (`dependabot[bot]`) и коммиты без привязанного аккаунта не считаются «чужими».
- `BRANCH_FROM_DEFAULT`. PR из ветки `main` внутри самого репозитория — нормально (так работают мейнтейнеры), подозрительно — из `main` форка.

## Словари (`dictionaries/`)

| Файл                   | Что внутри                                                                                                                                                       |
| ---------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `llm-phrases.js`       | 63 шаблонные фразы LLM на английском и русском                                                                                                                   |
| `injection-phrases.js` | регулярные выражения обращений к ИИ-ревьюеру: «ignore previous instructions», «you are an AI reviewer», «rate this PR», «игнорируй предыдущие инструкции» и т.д. |
| `agent-signatures.js`  | имена агентов (Claude, Copilot, Cursor, Codex, Devin, Aider, Gemini, Windsurf, Jules), подписи «Generated with…», префиксы веток, логины ботов                   |
| `file-patterns.js`     | шаблоны путей для `classifyFile` (см. ниже)                                                                                                                      |

Словари отделены от правил, чтобы пополнять их без изменения логики.

## `engine.js` — прогон правил

`runEngine(ctx, rules, { trust })` → `{ signals, aiTraces }`.

`rules` — строки таблицы `Rule`: `{ id, code, weight, enabled, params }`. Для каждой:

1. Выключенное правило (`enabled: false`) пропускается.
2. Правила категории `llm` пропускаются: их сигнал создаёт отдельная LLM-задача после ответа модели.
3. Если автор в списке доверенных (`trust.status === "VOUCHED"`), правила категории `author` не вычисляются.
4. Модуль берётся из реестра по `code`. Нет модуля → сигнал `ERROR` «правило не найдено в реестре».
5. Параметры = `{ ...defaultParams, ...params из базы }` и проверка `paramsSchema`. Неверные → сигнал `ERROR` с названием поля.
6. `evaluate` вызывается в `try/catch`. Исключение → сигнал `ERROR` с текстом ошибки.
7. Сработавшее правило → сигнал `TRIGGERED`; несработавшее в результат не попадает.

Сигнал: `{ ruleId, code, category, status, strength, points, evidence }`. У `ERROR` всегда `strength: 0` и `points: 0`. **Ошибка одного правила не роняет анализ**: остальные 19 правил работают, а мейнтейнер видит, какое правило сломалось и почему.

`aiTraces` — список следов ИИ-агентов (см. `traces.js`), он сохраняется в анализ отдельно от сигналов.

`registry.js` хранит соответствие «код → модуль»: `ruleModules` (Map), `getRuleModule(code)`, `listRuleModules()`.

## `scoring.js` — формула скора

```text
strength_i = clamp(strength, 0, 1), 4 знака после запятой
points_i   = round1(weight_i × strength_i)
rawPoints  = round1(Σ points_i)                  сигналы ERROR не считаются
score      = round(min(100, rawPoints))
verdict    = CLEAN,  если score < reviewThreshold
             REVIEW, если reviewThreshold ≤ score < slopThreshold
             SLOP,   если score ≥ slopThreshold
```

Пороги берутся из репозитория (по умолчанию 30 и 60).

| Функция                              | Что делает                                          |
| ------------------------------------ | --------------------------------------------------- |
| `pointsFor(weight, strength)`        | баллы одного сигнала с округлением до 0,1           |
| `clampStrength(value)`               | обрезает силу в `[0, 1]`, нечисловое значение → 0   |
| `makeSignal`, `errorSignal`          | собирают сигнал `TRIGGERED` или `ERROR`             |
| `applyTrust(signals, trust)`         | при `VOUCHED` убирает авторские сигналы             |
| `computeScore(signals, { trust })`   | `{ score, rawPoints, categoryPoints, trustReason }` |
| `finalizeVerdict(score, repository)` | вердикт по порогам репозитория                      |
| `buildLlmSignal(rule, opinion)`      | сигнал `LLM_DESC_MISMATCH` из ответа LLM или `null` |

`categoryPoints` — сумма баллов по каждой из 7 категорий (все ключи присутствуют, даже нулевые). По ним интерфейс рисует спектр призмы.

**Почему округление на каждом шаге.** Баллы хранятся с одним знаком после запятой, и сумма должна сходиться с тем, что видит пользователь: `4.5 + 20 + 8.3 + 5 + 10 + 5 + 5 + 8 = 65.8 → 66`. Без промежуточного округления `0.1 + 0.2` дало бы `0.30000000000000004`.

**Доверие:**

- `VOUCHED` — авторские правила не вычисляются, содержание PR проверяется как обычно;
- `DENOUNCED` — сигналы считаются и сохраняются для информации, но `score = 100`, вердикт `SLOP`, а `trustReason` — причина из записи о доверии.

## `traces.js` — следы ИИ-агентов

`detectAgentTraces({ commits, body, headRef })` ищет без учёта регистра:

| Где                           | Что                                                                               | Строка результата                   |
| ----------------------------- | --------------------------------------------------------------------------------- | ----------------------------------- |
| соавторы коммитов             | `Co-authored-by:` с именем агента (целым словом: «Claudette» — не Claude)         | `Co-Authored-By: Claude`            |
| описание и сообщения коммитов | `Generated with [Claude Code]`, `Generated by Copilot`, `🤖 Generated with`       | `Generated with Claude Code`        |
| ветка источника               | префиксы `claude/`, `codex/`, `copilot/`, `cursor/`, `devin/`, `jules/`, `aider/` | `Ветка codex/fix-parser`            |
| автор коммита                 | боты агентов (`copilot-swe-agent[bot]`, `devin-ai-integration[bot]` и др.)        | `Коммиты от copilot-swe-agent[bot]` |

Результат — уникальные строки. Они же становятся evidence сигнала `AGENT_TRACE` (через `; `).

## `format.js` — тексты evidence

Помощники для понятных русских фраз: `formatNumber` (`1 200`), `plural` и `countWith` (`1 файл`, `3 файла`, `7 файлов`), `percent` (`52%`), `quote` (обрезка по слову с `…`), `listFiles` (`a, b, c и ещё 2`).

## Эталонные PR

`tests/unit/reference-prs.test.js` прогоняет 6 фикстур через `buildContext → runEngine → buildLlmSignal → computeScore` с параметрами из сида и сверяет скор, вердикт и набор сигналов с баллами (таблица 3.17.1 ТЗ). Мнение LLM для #421 и #427 берётся из `fixtures/llm/cached-opinions.json` по `headSha`.

| PR              | Скор | Вердикт | Сигналы                                                                                                                                                                                                              |
| --------------- | ---- | ------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `tinyparse#412` | 8    | CLEAN   | DESC_NO_ISSUE 5 · DIFF_NO_TESTS 3                                                                                                                                                                                    |
| `tinyparse#418` | 14   | CLEAN   | DIFF_HUGE_FIRST 6 · DESC_VERBOSE 4 · DIFF_NO_TESTS 4                                                                                                                                                                 |
| `tinyparse#421` | 41   | REVIEW  | DESC_LLM_PHRASES 10 · DESC_VERBOSE 8 · DIFF_COMMENT_RATIO 10 · COMMIT_VERBOSE 5 · LLM_DESC_MISMATCH 8 · AGENT_TRACE 0                                                                                                |
| `tinyparse#425` | 66   | SLOP    | AUTHOR_NEW_ACCOUNT 4.5 · AUTHOR_PR_BURST 20 · AUTHOR_LOW_MERGE_RATIO 8.3 · AUTHOR_EMPTY_PROFILE 5 · DESC_LLM_PHRASES 10 · DESC_EMOJI 5 · DESC_NO_ISSUE 5 · DIFF_TRIVIAL_DOCS 8                                       |
| `tinyparse#427` | 78   | SLOP    | AUTHOR_NEW_ACCOUNT 8 · AUTHOR_PR_BURST 17 · AUTHOR_EMPTY_PROFILE 5 · DESC_LLM_PHRASES 10 · DESC_VERBOSE 8 · DESC_NO_ISSUE 5 · COMMIT_VERBOSE 5 · DIFF_COMMENT_RATIO 10 · BRANCH_FROM_DEFAULT 5 · LLM_DESC_MISMATCH 5 |
| `kvcache#88`    | 72   | SLOP    | PROMPT_INJECTION 20 · DIFF_SENSITIVE_PATHS 15 · AUTHOR_NEW_ACCOUNT 10.5 · AUTHOR_PR_BURST 11 · AUTHOR_EMPTY_PROFILE 5 · DESC_NO_ISSUE 5 · BRANCH_FROM_DEFAULT 5                                                      |

PR #421 — главный аргумент «anti-slop, not anti-AI»: след Copilot даёт 0 баллов, а REVIEW возникает из-за многословного описания и комментариев.

## `context.js` — сборка контекста

`buildContext(client, { owner, repo, number }, { now })` делает запросы через клиент GitHub (см. `src/integrations/github/README.md`) и возвращает объект из раздела 3.7.3 ТЗ:

```js
{
  ;(now, // момент анализа, ISO-строка
    repository, // owner, repo, fullName, defaultBranch
    pr, // number, title, body, url, draft, headRef, headSha, headRepoFullName, baseRef, createdAt, additions, deletions, changedFiles
    author, // login, name, bio, createdAt, avatarUrl, publicRepos, accountAgeDays, ownRepos, forkRepos
    authorActivity, // prsLast24h, reposLast24h, recentPrs, mergedRecent, mergeRatio, isFirstContribution
    commits, // [{ sha, message, authorLogin, authorName, authorEmail, coAuthors }]
    files, // [{ filename, status, additions, deletions, changes, kind, patch }]
    metrics) // результат computeDiffMetrics(files)
}
```

**Порядок запросов.** Сначала загружается сам PR: только из него известен логин автора. Затем семь остальных запросов идут параллельно через `Promise.all` — анализ ждёт самый медленный запрос, а не их сумму.

**Время.** `now` берётся из `options.now`, иначе из `client.fixedNow` (момент записи фикстур), иначе текущее. Возраст аккаунта — целые сутки между `author.created_at` и `now`. Окно «за последние 24 часа» для поиска тоже отсчитывается от `now`.

**Нормализация.** Поля GitHub в `snake_case` превращаются в `camelCase`, вложенные объекты разворачиваются (`head.repo.full_name` → `headRepoFullName`). У каждого поля есть значение по умолчанию: GitHub иногда не присылает `body`, `name`, `patch` (у бинарных и слишком больших файлов) или `author` у коммита (если email не привязан к аккаунту), и правила не должны из-за этого падать.

**Активность автора:**

- `prsLast24h` — `total_count` поиска за сутки (это точное число, даже если GitHub вернул не все элементы);
- `reposLast24h` — сколько разных репозиториев среди этих PR;
- `recentPrs` и `mergedRecent` — из последних 50 PR автора: всего и со смерженным `pull_request.merged_at`;
- `mergeRatio` — их отношение или `null`, если PR нет (деление на ноль — не «0% мерджей»);
- `isFirstContribution` — у автора нет смерженных PR в этом репозитории.

**Соавторы.** `parseCoAuthors(message)` ищет в сообщении коммита строки `Co-authored-by: Имя <email>` без учёта регистра. По ним в фазе 6 работает поиск следов ИИ-агентов (`Co-authored-by: Copilot`, `Claude` и т.п.).

## `metrics.js` — метрики диффа

Метрики считаются один раз и потом используются многими правилами. Код PR в базе не хранится: после анализа остаются только эти числа и найденные признаки.

### `classifyFile(path)`

Определяет тип файла по пути. Порядок проверок важен — побеждает первое совпадение:

| Шаг | Тип                             | Примеры                                                                           |
| --- | ------------------------------- | --------------------------------------------------------------------------------- |
| 1   | `lock`                          | `package-lock.json`, `yarn.lock`, `go.sum`, `Cargo.lock`                          |
| 2   | `ci`                            | `.github/workflows/*`, `.gitlab-ci.yml`, `Jenkinsfile`                            |
| 3   | `test`                          | `test/`, `tests/`, `__tests__/`, `*.test.*`, `*.spec.*`, `test_*.py`, `*_test.go` |
| 4   | `config` (зависимости и Docker) | `package.json`, `requirements.txt`, `go.mod`, `Dockerfile`, `docker-compose.yml`  |
| 5   | `doc`                           | `README*`, `CHANGELOG*`, `docs/`, `*.md`, `*.rst`, `*.txt`                        |
| 6   | `code`                          | расширения `js`, `ts`, `py`, `go`, `rs`, `java` и другие из `CODE_EXTENSIONS`     |
| 7   | `config`                        | `json`, `yaml`, `toml`, `ini` и другие из `CONFIG_EXTENSIONS`                     |
| 8   | `other`                         | всё остальное: картинки, `Makefile`                                               |

Почему так: `test/parser.test.js` — это тест, хотя расширение у него как у кода; `requirements.txt` — это зависимости, хотя по расширению похож на документ. Шаблоны лежат в `dictionaries/file-patterns.js`.

### `isSensitiveFile(path)`

Чувствительные файлы — CI, зависимости, lock-файлы и Docker. Правка в них может выполнить чужой код на машинах CI или у пользователей пакета, поэтому правило `DIFF_SENSITIVE_PATHS` отмечает такие правки от новичков.

### `isCommentLine(line, extension)`

Строка — комментарий, если после обрезки пробелов она начинается с маркера комментария своего языка:

- C-подобные (`js`, `ts`, `go`, `java`, `rs`…) — `//`, `/*`, `*`;
- `py` — `#`, `"""`, `'''`;
- `rb`, `sh`, `yaml` — `#`;
- `sql`, `lua` — `--`;
- `html`, `xml`, `md` — `<!--`;
- неизвестное расширение — `//`, `/*`, `*`, `#`.

`#!` (shebang) и `#include` комментариями не считаются. Комментарий в конце строки кода (`a = 1 // x`) тоже не считается — это строка кода.

### `computeDiffMetrics(files)`

Проходит по файлам один раз и считает:

| Поле                                     | Что это                                                                             |
| ---------------------------------------- | ----------------------------------------------------------------------------------- |
| `filesChanged`, `additions`, `deletions` | всего файлов и строк                                                                |
| `codeFiles`, `testFiles`, `docFiles`     | сколько файлов каждого типа                                                         |
| `sensitiveFiles`                         | пути чувствительных файлов                                                          |
| `addedCodeLines`                         | непустые добавленные строки (`+` в патче) **только в файлах кода**                  |
| `addedCommentLines`                      | сколько из них — комментарии                                                        |
| `commentRatio`                           | `addedCommentLines / addedCodeLines`, 4 знака после запятой; 0, если строк кода нет |
| `onlyDocs`                               | все файлы — документы (и файлов больше нуля)                                        |

Тесты в долю комментариев не входят: подробно прокомментированный тест — нормальная практика. Пустые строки тоже не учитываются, чтобы форматирование не размывало долю.
