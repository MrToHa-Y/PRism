# ER-диаграмма PRism

Схема базы данных — `apps/api/prisma/schema.prisma`. В ней 8 моделей: шесть предметных (`User`, `Repository`, `Analysis`, `AnalysisSignal`, `Rule`, `TrustEntry`) и две инфраструктурные (`RefreshToken`, `AuditLog`). Основная сущность с полным CRUD — `Analysis`.

```mermaid
erDiagram
  User ||--o{ RefreshToken : "имеет сессии"
  User |o--o{ Repository : "добавил (addedBy)"
  User |o--o{ Analysis : "запустил (createdBy)"
  User |o--o{ Analysis : "решил (decidedBy)"
  User |o--o{ TrustEntry : "внёс (createdBy)"
  User |o--o{ AuditLog : "действовал (actor)"
  Repository ||--o{ Analysis : "содержит"
  Analysis ||--o{ AnalysisSignal : "состоит из"
  Rule ||--o{ AnalysisSignal : "породило"

  User {
    Int id PK
    String email UK
    String name
    Role role "USER | ADMIN"
    String passwordHash "никогда не отдаётся в API"
    String githubLogin UK "nullable"
    DateTime lastLoginAt "nullable"
    DateTime createdAt
    DateTime updatedAt
  }

  RefreshToken {
    Int id PK
    String tokenHash UK "SHA-256, сам токен не хранится"
    String familyId "цепочка ротации"
    Int userId FK
    DateTime expiresAt
    DateTime usedAt "nullable"
    DateTime revokedAt "nullable"
    String userAgent "nullable"
    String ip "nullable"
    DateTime createdAt
  }

  Repository {
    Int id PK
    String fullName UK "owner/name"
    String owner
    String name
    Int githubRepoId UK "nullable"
    Int installationId "nullable, GitHub App"
    String defaultBranch "nullable"
    Int reviewThreshold "30"
    Int slopThreshold "60"
    Boolean autoAnalyze
    Boolean checkRunEnabled
    Boolean isDemo
    Int addedById FK "nullable"
    DateTime createdAt
    DateTime updatedAt
  }

  Analysis {
    Int id PK
    Int repositoryId FK
    Int createdById FK "nullable"
    Int prNumber
    String prUrl
    String prKey "owner/name#N"
    String title
    String authorLogin
    String headSha
    AnalysisStatus status "QUEUED | RUNNING | DONE | FAILED"
    AnalysisStage stage
    AnalysisTrigger trigger "MANUAL | WEBHOOK | SEED"
    Int score "nullable, 0-100"
    Verdict verdict "nullable, CLEAN | REVIEW | SLOP"
    Json categoryPoints "баллы по 7 категориям"
    String_array aiTraces
    Json metrics "только числа, без кода"
    TrustStatus trustStatus "nullable"
    LlmStatus llmStatus
    Json llmOpinion "nullable"
    Decision decision "PENDING и 3 решения"
    Int decidedById FK "nullable"
    DateTime decidedAt "nullable"
    Boolean isReference
    DateTime createdAt
  }

  AnalysisSignal {
    Int id PK
    Int analysisId FK
    Int ruleId FK
    SignalStatus status "TRIGGERED | ERROR"
    Float strength "0-1"
    Float points "strength x weight"
    String evidence
  }

  Rule {
    Int id PK
    String code UK
    String name
    RuleCategory category "7 категорий"
    String description
    String howToAvoid
    String exampleEvidence
    Int weight
    Boolean enabled
    Json params "пороги правила"
    DateTime updatedAt
  }

  TrustEntry {
    Int id PK
    String login UK
    TrustStatus status "VOUCHED | DENOUNCED"
    String reason
    Int createdById FK "nullable"
    DateTime createdAt
    DateTime updatedAt
  }

  AuditLog {
    Int id PK
    Int actorId FK "nullable"
    String action
    String entity
    String entityId
    Json before "nullable"
    Json after "nullable"
    String requestId "nullable"
    DateTime createdAt
  }
```

На диаграмме у `Analysis` показаны только ключевые поля. Полный список (ветки, размеры диффа, ошибки, версия движка, время выполнения, id Check Run) — в `schema.prisma`.

## Связи и что происходит при удалении

| Связь | Тип | `onDelete` | Зачем так |
|---|---|---|---|
| `User` → `RefreshToken` | 1 : N | `Cascade` | Удалили пользователя — его сессии теряют смысл |
| `User` → `Repository.addedBy` | 0..1 : N | `SetNull` | Репозиторий и его история остаются, даже если добавивший ушёл |
| `User` → `Analysis.createdBy` | 0..1 : N | `SetNull` | Автоанализ по вебхуку запускает система, поэтому поле необязательно |
| `User` → `Analysis.decidedBy` | 0..1 : N | `SetNull` | Решение остаётся в истории и в точности правил |
| `User` → `TrustEntry.createdBy` | 0..1 : N | `SetNull` | Запись в списке доверия важнее того, кто её внёс |
| `User` → `AuditLog.actor` | 0..1 : N | `SetNull` | Журнал аудита нельзя терять |
| `Repository` → `Analysis` | 1 : N | `Restrict` | Репозиторий с анализами удалить нельзя: Prisma `P2003` → ответ 409 |
| `Analysis` → `AnalysisSignal` | 1 : N | `Cascade` | Сигналы — часть анализа и удаляются вместе с ним |
| `Rule` → `AnalysisSignal` | 1 : N | `Restrict` | Правило с сигналами не удаляется, его можно только выключить |

Связь `User` ↔ `Analysis` двойная: «кто запустил» и «кто принял решение». Поэтому в Prisma у неё именованные отношения `AnalysisCreatedBy` и `AnalysisDecidedBy`.

## Ограничения и индексы

- `User.email`, `User.githubLogin`, `Repository.fullName`, `Repository.githubRepoId`, `Rule.code`, `TrustEntry.login`, `RefreshToken.tokenHash` — уникальные.
- `Analysis @@unique([repositoryId, prNumber, headSha, isReference])` — один коммит PR анализируется один раз (эталон из сида не мешает рабочему анализу того же коммита). Повтор даёт Prisma `P2002` → ответ 409 `ANALYSIS_EXISTS`.
- `AnalysisSignal @@unique([analysisId, ruleId])` — одно правило даёт не больше одного сигнала на анализ.
- Индексы `Analysis(repositoryId, createdAt)`, `authorLogin`, `prKey`, `status`, `createdById`, `createdAt` нужны для списка Входящих, фильтров, профиля автора и статистики за период.
- Индексы `AuditLog(createdAt)`, `(entity, entityId)`, `actorId` нужны для фильтров журнала аудита.

## Почему данные устроены именно так

- **Дифф не хранится.** В `Analysis.metrics` лежат только числа (файлы, строки, доли), в `AnalysisSignal.evidence` — короткое доказательство. Это принцип «минимум данных».
- **`strength` хранится отдельно от `points`.** Сила срабатывания (0–1) не зависит от веса правила, поэтому симулятор пересчитывает скор при новых весах без запросов к GitHub.
- **Сохраняются только сработавшие и упавшие правила.** Не сработавшие вычисляются как «включённые правила минус сигналы», так таблица сигналов не разрастается.
- **`categoryPoints` денормализован.** Сумма баллов по 7 категориям лежит прямо в анализе, поэтому список Входящих рисует полосу спектра без загрузки сигналов.
- **Refresh-токены хранятся как хеш.** Утечка базы не даёт рабочих токенов; `familyId` позволяет отозвать всю цепочку при повторном использовании токена.
