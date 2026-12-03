import { useMutation, useQuery } from "@tanstack/react-query"
import { Plug, Plus } from "lucide-react"
import { useState } from "react"
import { useNavigate } from "react-router"
import { qk } from "@/api/queryKeys.js"
import { getInstallUrl, listRepositories } from "@/api/repositories.js"
import { Button } from "@/components/ui/Button.jsx"
import { ErrorState } from "@/components/ui/ErrorState.jsx"
import { InlineAlert } from "@/components/ui/InlineAlert.jsx"
import { Skeleton } from "@/components/ui/Skeleton.jsx"
import { useToast } from "@/components/ui/ToastProvider.jsx"
import { Tooltip } from "@/components/ui/Tooltip.jsx"
import { AddRepositoryModal } from "@/features/repositories/AddRepositoryModal.jsx"
import { ConnectSchema } from "@/features/repositories/ConnectSchema.jsx"
import { RepoCard } from "@/features/repositories/RepoCard.jsx"
import repo from "@/features/repositories/Repositories.module.css"
import { useConfig } from "@/hooks/useConfig.js"
import { cx } from "@/lib/cx.js"
import { messageFor } from "@/lib/errors.js"
import page from "../AppPage.module.css"
import { PageTitle } from "@/components/layout/PageTitle.jsx"

const LIST = { limit: 100 }

const STEPS = [
  {
    title: "Установите GitHub App на репозиторий",
    text: "PRism попросит только чтение кода и PR и запись Check Run"
  },
  {
    title: "Откройте или обновите пул-реквест",
    text: "GitHub пришлёт вебхук, анализ встанет в очередь"
  },
  {
    title: "Анализ появится во Входящих через несколько секунд",
    text: "Решение — подтвердить слоп или отметить ложное срабатывание — за вами"
  }
]

function EmptyRepositories({ installButton, onAdd }) {
  return (
    <section className={cx("glass", repo.empty)} aria-labelledby="repos-empty-title">
      <div className={repo.emptyText}>
        <h2 id="repos-empty-title" className={repo.emptyTitle}>
          Подключите первый репозиторий
        </h2>
        <ol className={repo.steps}>
          {STEPS.map((step, index) => (
            <li key={step.title} className={repo.step}>
              <span className={repo.stepIndex}>{index + 1}</span>
              <span>
                <span className={repo.stepTitle}>{step.title}</span>
                <span className={repo.stepText}>{step.text}</span>
              </span>
            </li>
          ))}
        </ol>
        <div className={page.actions}>
          {installButton}
          <Button iconLeft={<Plus size={16} strokeWidth={1.75} />} onClick={onAdd}>
            Добавить вручную
          </Button>
        </div>
      </div>
      <ConnectSchema />
    </section>
  )
}

export default function RepositoriesPage() {
  const navigate = useNavigate()
  const toast = useToast()
  const { flags, githubMode } = useConfig()
  const [adding, setAdding] = useState(false)
  const query = useQuery({
    queryKey: qk.repositories.list(LIST),
    queryFn: ({ signal }) => listRepositories(LIST, { signal })
  })
  const install = useMutation({
    mutationFn: () => getInstallUrl(),
    onSuccess: (data) => {
      if (data?.url) {
        window.location.assign(data.url)
      }
    },
    onError: (error) => toast.error(messageFor(error))
  })
  const repositories = query.data?.data ?? []
  const appEnabled = Boolean(flags.GITHUB_APP)

  const installButton = (
    <Tooltip content={appEnabled ? null : "GitHub App не настроен на сервере (флаг GITHUB_APP)"}>
      <Button
        variant="primary"
        spectral={appEnabled}
        iconLeft={<Plug size={16} strokeWidth={1.75} />}
        onClick={appEnabled ? () => install.mutate() : undefined}
        aria-disabled={!appEnabled || undefined}
        loading={install.isPending}
      >
        Установить GitHub App
      </Button>
    </Tooltip>
  )

  return (
    <div className={page.page}>
      <PageTitle>Репозитории</PageTitle>
      <header className={page.header}>
        <div className={page.heading}>
          <h1 className={page.title}>Репозитории</h1>
          <p className={page.lead}>Источники пул-реквестов для анализа</p>
        </div>
        {repositories.length ? (
          <div className={page.actions}>
            {installButton}
            <Button
              iconLeft={<Plus size={16} strokeWidth={1.75} />}
              onClick={() => setAdding(true)}
            >
              Добавить вручную
            </Button>
          </div>
        ) : null}
      </header>
      {githubMode === "fixtures" ? (
        <InlineAlert tone="info">Демо-режим: данные GitHub берутся из фикстур</InlineAlert>
      ) : null}
      {query.error ? (
        <ErrorState error={query.error} onRetry={() => query.refetch()} />
      ) : query.isPending ? (
        <div className={repo.grid}>
          {[0, 1, 2].map((index) => (
            <Skeleton key={index} height={208} radius="var(--radius-lg)" />
          ))}
        </div>
      ) : repositories.length === 0 ? (
        <EmptyRepositories installButton={installButton} onAdd={() => setAdding(true)} />
      ) : (
        <div className={repo.grid}>
          {repositories.map((repository) => (
            <RepoCard key={repository.id} repository={repository} />
          ))}
        </div>
      )}
      <AddRepositoryModal
        open={adding}
        onClose={() => setAdding(false)}
        onCreated={(repository) => navigate(`/app/repositories/${repository.id}`)}
      />
    </div>
  )
}
