# Исследования для дизайна PRism

| Что | Ссылка | Лицензия | Где применить | Вердикт | Почему |
|---|---|---|---|---|---|
| ittybitty: Fluted Glass | https://ittybitty.dev/shaders/fluted-glass | MIT («Copy it, change it, ship it») | Фон входа/регистрации, полоса hero, финальный CTA, прогресс анализа | Берём | Рифлёное стекло, каждое ребро — линза; статичный, лёгкий. Прямое попадание в референс Vitrium Opus |
| ittybitty: Spectrum | https://ittybitty.dev/shaders/spectrum | MIT | Подложка под Fluted Glass | Берём | «Свет, разложенный призмой и размазанный шероховатым стеклом» — источник цвета для рифления |
| ittybitty: Rays | https://ittybitty.dev/shaders/rays | MIT | 404, 403, пустое состояние Входящих | Берём | Мягкие лучи от одного источника — совпадает с правилом «один источник света» |
| ittybitty: Grain | https://ittybitty.dev/ | MIT | Глобальная фактура | Референс | В кабинете достаточно CSS-шума (раздел 6.6), шейдер не нужен |
| ittybitty: Diamond | https://ittybitty.dev/shaders/diamond | MIT | Анимация успешного анализа | Референс | Радужная «игра» камня ярче нашей палитры — только после перекраски |
| ittybitty: Holo Card | https://ittybitty.dev/shaders/holo-card | MIT | Карточка PR #5 на лендинге при наведении | Берём (один раз) | Единственное «вау» на секцию демо |
| TappyPrism: Diamond Caustics | https://prism.tappypotato.com/gallery.html | MIT (Radiant, Paul Bakaus) | Запасной фон hero | Референс | Если 3D-призма не успеет — замедлить в 3–4 раза |
| TappyPrism: Chromatic Bloom | https://prism.tappypotato.com/gallery.html | MIT | Свечения лендинга | Не берём | CSS-свечений достаточно, лишний WebGL-контекст |
| TappyPrism: Dither Gradient | https://prism.tappypotato.com/gallery.html | MIT | Фактура 404 | Референс | Только 6–8% непрозрачности |
| Glass Prism Hero (21st.dev) | https://21st.dev/@romanvasnev/components/glass-prism-hero | MIT | Hero лендинга | Референс | Дисперсия по закону Снелла на чистом WebGL без three.js — лучший кандидат на лёгкую hero-призму |
| Vercel Prism (Codrops, 09.2026) | https://tympanus.net/codrops/2026/09/03/from-rays-to-meshes-building-vercels-prism-with-vgpu/ | Статья | Hero, проход света | Референс | Показывает, как сделать призму от физики лучей; наш PrismBeam должен отличаться — у нас лучи = данные |
| Linear UI redesign (LCH) | https://linear.app/blog/how-we-redesigned-the-linear-ui | Статья | Нейтральные поверхности, ступени elevation | Референс | Генерация поверхностей в перцептивном пространстве (LCH) — подтверждает решение брифа строить палитру в OKLCH |
| Linear: design refresh | https://linear.app/blog/behind-the-latest-design-refresh | Статья | Topbar, сайдбар, плотность | Референс | Спокойный хром, иконки-пилюли, один акцент — эталон «спокойного» кабинета |
| Unbounded | https://fonts.google.com/specimen/Unbounded | OFL 1.1 | Display | Берём | Вариативный 200–900, кириллица есть |
| Inter, JetBrains Mono | Google Fonts | OFL 1.1 | Текст, моно | Берём | Кириллица, табличные цифры |
| Lucide | https://lucide.dev | ISC | Иконки 20/16, stroke 1.5 | Берём | Один набор, ровная геометрия |

## Выводы для макета

1. Конкуренты-эталоны тёмных инструментов (Linear, Vercel, PostHog, Grafana) сходятся в одном: почти чёрная основа, ступени поверхностей вместо теней, один акцент. Это совпадает с разделом 2 брифа — цвет оставляем только данным.
2. Все «призменные» hero в сети (Vercel, 21st.dev, Framer Prism Fan) — декоративные: спектр там ничего не значит. Отличие PRism — толщина и угол каждого луча считаются из баллов категорий. Это главный аргумент на защите, и PrismBeam рисуется по формулам 8.1, а не «на глаз».
3. Все эффекты, которые идут в код, — MIT (ittybitty, TappyPrism/Radiant). Striktly и Three.js Lab — только референсы.
