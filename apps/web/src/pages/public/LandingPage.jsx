import { RefractionBackground } from "@/components/prism/RefractionBackground.jsx"
import { HeroSection } from "@/features/landing/HeroSection.jsx"
import { HowItWorks } from "@/features/landing/HowItWorks.jsx"
import styles from "@/features/landing/Landing.module.css"
import {
  CategorySpectrum,
  Comparison,
  FactsStrip,
  FinalCta,
  Principles,
  ReferencePrs
} from "@/features/landing/LandingSections.jsx"
import { useHashScroll } from "@/hooks/useHashScroll.js"
import { HERO_PR_SUFFIX, demoItems, useDemoList } from "@/hooks/useDemoLink.js"

export default function LandingPage() {
  const demo = useDemoList()
  const items = demoItems(demo.data)
  const hero = items.find((item) => item.prKey?.endsWith(HERO_PR_SUFFIX)) ?? items[0]
  const demoLink = hero ? `/demo/${hero.id}` : "/demo/5"
  useHashScroll()

  return (
    <div className={styles.page}>
      <title>PRism — разложи пул-реквест на спектр</title>
      <meta
        name="description"
        content="PRism пропускает каждый пул-реквест через 20 объяснимых правил и показывает, на что он распадается. Решение всегда за человеком."
      />
      <RefractionBackground variant="landing" className={styles.bg} />
      <HeroSection demoLink={demoLink} />
      <div className={styles.container}>
        <FactsStrip />
        <HowItWorks />
        <CategorySpectrum />
        <Comparison />
        <ReferencePrs items={items} loading={demo.isPending} heroSuffix={HERO_PR_SUFFIX} />
        <Principles />
      </div>
      <FinalCta demoLink={demoLink} />
    </div>
  )
}
