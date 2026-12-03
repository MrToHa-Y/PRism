# Сторонние материалы

Чужой код, шрифты и иконки, которые входят в сборку PRism, с источником и лицензией. Код эффектов берётся только под MIT, ISC или OFL. Сайты без явной лицензии служили только референсами (журнал — `docs/design-research.md`).

## Код эффектов

| Что | Источник | Лицензия | Где в проекте | Изменения |
| --- | --- | --- | --- | --- |
| ittybitty: runtime, layers, container, pointer, texture | https://ittybitty.dev | MIT | `apps/web/src/vendor/ittybitty/` | Без изменений, заголовок с лицензией в каждом файле сохранён. Контрольные суммы — в README папки |
| ittybitty: Spectrum | https://ittybitty.dev/shaders/spectrum | MIT | `vendor/ittybitty/spectrum.js` → фон входа и регистрации, фон финального призыва лендинга (пресет `cta`) | Без изменений. Параметры пресетов заданы снаружи, в `ShaderCanvas.jsx` |
| ittybitty: Fluted Glass | https://ittybitty.dev/shaders/fluted-glass | MIT | `vendor/ittybitty/fluted-glass.js` → фон входа и регистрации, фон финального призыва лендинга | Без изменений |

Лицензия MIT разрешает использовать, копировать, изменять и распространять код при сохранении уведомления об авторстве и лицензии. Уведомление сохранено в заголовке каждого файла (`https://ittybitty.dev (MIT)`).

## Шрифты

| Шрифт | Пакет | Лицензия | Роль |
| --- | --- | --- | --- |
| Unbounded | `@fontsource/unbounded` | SIL Open Font License 1.1 | Заголовки от 28 px и цифра скора |
| Inter | `@fontsource-variable/inter` | SIL Open Font License 1.1 | Интерфейс |
| JetBrains Mono | `@fontsource/jetbrains-mono` | SIL Open Font License 1.1 | SHA, логины, коды правил, числа |

Шрифты подключаются из npm-пакетов и раздаются вместе с приложением, без запросов к Google Fonts.

## Библиотеки графики

| Библиотека | Пакет | Лицензия | Где |
| --- | --- | --- | --- |
| three.js | `three` | MIT | Стеклянная призма отчёта (`components/prism/PrismScene.js`). Грузится отдельным чанком только на странице отчёта и только при WebGL2 и ширине от 480 px |
| Recharts | `recharts` | MIT | Графики: тренд вердиктов и донат решений на дашборде, точечный график скоров на страницах репозитория и автора (`components/charts`). Чанки грузятся после первой отрисовки страницы |

Шейдеры лучей и вспышек призмы (`components/prism/sceneShaders.js`), процедурное окружение для отражений, спарклайн и полосы топа сигналов написаны для проекта.

## Иконки

| Набор | Пакет | Лицензия | Где |
| --- | --- | --- | --- |
| Lucide | `lucide-react` | ISC | Иконки интерфейса, толщина линии 1.5 |

Иконки категорий правил (`CategoryGlyph`), логотип PRism и иллюстрации пустых состояний нарисованы для проекта.

## Только референсы (код не использовался)

prism.tappypotato.com, threejslab.com, striktly.com/shaders, seer-js.com, labs.noomoagency.com, mirages.nrly.fun, liquid-glass-carousel-taupe.vercel.app — источники идей для света, стекла и дисперсии (фаза 14: гранёное стекло, френелевские кромки, RGB-кайма). Лицензии у них не указаны, поэтому код с них в проект не копировался. Скриншоты — в `docs/design-refs/research/phase14-*`, записи — в `docs/design-research.md`.
