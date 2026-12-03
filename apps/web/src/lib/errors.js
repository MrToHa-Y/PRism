const MESSAGES = {
  VALIDATION_ERROR: "Проверьте поля формы",
  INVALID_JSON: "Не удалось прочитать запрос",
  INVALID_CREDENTIALS: "Неверный email или пароль",
  UNAUTHORIZED: "Войдите, чтобы продолжить",
  TOKEN_EXPIRED: "Сессия истекла. Войдите снова",
  TOKEN_INVALID: "Сессия истекла. Войдите снова",
  TOKEN_REUSE: "Сессия завершена из соображений безопасности. Войдите снова",
  FORBIDDEN: "Недостаточно прав для этого действия",
  NOT_FOUND: "Ничего не найдено",
  PR_NOT_FOUND: "Пул-реквест не найден на GitHub",
  REPOSITORY_NOT_FOUND: "Репозиторий не найден на GitHub",
  FEATURE_DISABLED: "Эта функция выключена на сервере",
  EMAIL_TAKEN: "Этот email уже зарегистрирован",
  ANALYSIS_EXISTS: "Этот коммит уже проанализирован",
  ANALYSIS_NOT_READY: "Анализ ещё не завершён",
  TRUST_EXISTS: "Запись для этого логина уже есть",
  REPOSITORY_HAS_ANALYSES: "У репозитория есть анализы — сначала удалите их",
  CANNOT_CHANGE_OWN_ROLE: "Нельзя изменить собственную роль",
  CONFLICT: "Данные изменились. Обновите страницу",
  RATE_LIMITED: "Слишком много запросов. Попробуйте чуть позже",
  GITHUB_RATE_LIMITED: "GitHub ограничил запросы. Анализ продолжится после сброса лимита",
  GITHUB_UNAVAILABLE: "GitHub сейчас недоступен",
  DB_UNAVAILABLE: "База данных недоступна",
  QUEUE_UNAVAILABLE: "Очередь анализов недоступна",
  NETWORK_ERROR: "Нет соединения с сервером",
  INTERNAL_ERROR: "Что-то погасло на сервере. Мы уже записали ошибку"
}

export function messageFor(error) {
  if (!error) {
    return ""
  }
  if (error.code && MESSAGES[error.code]) {
    return MESSAGES[error.code]
  }
  if (error.status >= 500) {
    return MESSAGES.INTERNAL_ERROR
  }
  return error.message || MESSAGES.INTERNAL_ERROR
}

export function retryAfterSeconds(error, fallback = 60) {
  const value = Number(error?.retryAfter)
  return Number.isFinite(value) && value > 0 ? Math.ceil(value) : fallback
}
