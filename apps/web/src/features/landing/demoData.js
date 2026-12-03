export const HERO_PR = {
  prKey: "openfield/tinyparse #427",
  sha: "9f3c2a1",
  score: 78,
  verdict: "SLOP",
  categoryPoints: {
    author: 30,
    description: 23,
    commits: 5,
    diff: 10,
    branch: 5,
    traces: 0,
    llm: 5
  },
  signalCounts: { author: 3, description: 3, commits: 1, diff: 1, branch: 1, llm: 1 }
}

export const SAMPLE_PRS = [
  {
    key: "CLEAN",
    label: "CLEAN",
    prKey: "openfield/tinyparse #412",
    score: 8,
    verdict: "CLEAN",
    categoryPoints: { author: 0, description: 5, commits: 0, diff: 3, branch: 0, traces: 0, llm: 0 }
  },
  {
    key: "REVIEW",
    label: "REVIEW",
    prKey: "openfield/tinyparse #421",
    score: 41,
    verdict: "REVIEW",
    categoryPoints: {
      author: 0,
      description: 18,
      commits: 5,
      diff: 10,
      branch: 0,
      traces: 0,
      llm: 8
    }
  },
  {
    key: "SLOP",
    label: "SLOP",
    prKey: HERO_PR.prKey,
    score: HERO_PR.score,
    verdict: HERO_PR.verdict,
    categoryPoints: HERO_PR.categoryPoints
  }
]

export const FACTS = [
  { value: "20", label: "правил в движке" },
  { value: "7", label: "категорий сигналов" },
  { value: "0", label: "автоматических закрытий" },
  { value: "< 2 с", label: "на анализ" }
]

export const PRINCIPLES = [
  {
    title: "Сначала детерминизм",
    text: "Скор считают правила с весами. LLM — только второе мнение и одно правило из двадцати, которое может лишь добавить баллы."
  },
  {
    title: "Каждый балл объяснён",
    text: "У сигнала есть правило, вес, сила и доказательство: цитата из описания, файл из диффа, возраст аккаунта."
  },
  {
    title: "Никогда не закрываем PR сами",
    text: "PRism публикует нейтральную проверку и не ставит failure. Подтвердить или отклонить вердикт может только человек."
  },
  {
    title: "Правила измеряют свою точность",
    text: "Каждое решение мейнтейнера попадает в статистику. Правило с низкой точностью видно сразу, а его вес можно снизить в симуляторе."
  }
]

export const COMPARISON = {
  columns: [
    { key: "prism", label: "PRism" },
    { key: "reviewers", label: "ИИ-ревьюеры кода" },
    { key: "detectors", label: "Детекторы ИИ-текста" },
    { key: "manual", label: "Ручной триаж" }
  ],
  rows: [
    {
      label: "Объяснимость",
      prism: "Правило, вес и доказательство у каждого балла",
      reviewers: "Комментарии без единой шкалы",
      detectors: "Одна вероятность без причин",
      manual: "В голове мейнтейнера"
    },
    {
      label: "Работа без LLM",
      prism: true,
      reviewers: false,
      detectors: false,
      manual: true
    },
    {
      label: "Точность правил",
      prism: "Считается по решениям",
      reviewers: false,
      detectors: false,
      manual: false
    },
    {
      label: "Человек в цикле",
      prism: "Решение всегда за мейнтейнером",
      reviewers: "Предлагают правки",
      detectors: false,
      manual: true
    },
    {
      label: "Бесплатно и self-host",
      prism: "MIT, Docker Compose",
      reviewers: "Чаще платная подписка",
      detectors: "Чаще облачный сервис",
      manual: "Время мейнтейнеров"
    }
  ]
}
