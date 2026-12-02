# Как внести вклад в PRism

PRism проверяет пул-реквесты на признаки низкокачественной генерации. Поэтому к своим PR мы относимся так же строго, как PRism относится к чужим: каждый PR сам проходит через PRism (dogfooding).

## Перед началом

1. Node.js 24 (`nvm use`), Docker Desktop.
2. `npm install`, затем `npm run setup` — создаст `.env`, поднимет PostgreSQL и Redis, применит миграции и сид.
3. `npm run dev` — api на :3000, worker, web на :5173.

## Стиль кода

- JavaScript ES Modules, без TypeScript.
- Без точек с запятой, двойные кавычки, отступ 2 пробела.
- Без комментариев в коде — объяснения пишутся в `README.md` папки.
- `npm run lint` и `npm run format` должны проходить без ошибок.

## Коммиты

Формат [Conventional Commits](https://www.conventionalcommits.org/ru/): `feat(api): ...`, `fix(web): ...`, `test(analyzer): ...`, `docs: ...`, `chore: ...`.

## Тесты

- `npm test` — все пакеты.
- `npm run test:coverage` — покрытие; для `analyzer`, `services`, `middleware` порог 80%.
- Новое правило движка = тест на срабатывание, тест на несрабатывание и обновление каталога.

## Что писать в описании PR

- Что сделано и зачем, ссылка на issue (`Fixes #N`).
- Как проверить руками.
- Ссылка на issue вместо общих фраз: PRism добавит баллы за `DESC_NO_ISSUE` и `DESC_LLM_PHRASES` — посмотрите каталог правил (`/rules`), чтобы понять, за что.
