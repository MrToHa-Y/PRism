# analyzer — движок анализа PR

Анализатор получает пул-реквест и выдаёт скор от 0 до 100 со списком сработавших правил. Работает в три шага:

1. **Контекст** (`context.js`) — собрать всё, что известно о PR, в один объект.
2. **Правила** (фаза 6) — каждое из 20 правил смотрит на контекст и решает, сработало ли оно и с какой силой.
3. **Скор** (фаза 6) — баллы правил складываются, из суммы получается вердикт.

Сейчас готов первый шаг.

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
