import {
  createRepositoryBody,
  idParam,
  paginated,
  repositoriesQuery,
  repositoryDetail,
  repositoryItem,
  updateRepositoryBody
} from "@prism/shared"
import { bearer, body, errors, json } from "../helpers.js"

const ITEM = "/api/repositories/{id}"
const NOT_FOUND = "Репозиторий не найден (NOT_FOUND)"
const common = { tags: ["Репозитории"], security: bearer }

export function registerRepositoriesPaths(registry) {
  registry.registerPath({
    ...common,
    method: "get",
    path: "/api/repositories",
    summary: "Список репозиториев",
    description: "USER видит добавленные им репозитории, ADMIN — все. Поиск q по owner/name.",
    request: { query: repositoriesQuery },
    responses: {
      200: json("Страница репозиториев", paginated(repositoryItem, "RepositoriesListResponse")),
      ...errors({ 400: null, 401: null })
    }
  })
  registry.registerPath({
    ...common,
    method: "post",
    path: "/api/repositories",
    summary: "Добавить репозиторий",
    description:
      "Проверяет, что репозиторий существует на GitHub, и сохраняет его id и ветку по умолчанию.",
    request: body(createRepositoryBody),
    responses: {
      201: json("Репозиторий добавлен", repositoryItem),
      ...errors({
        400: null,
        401: null,
        404: "Репозиторий не найден на GitHub (REPOSITORY_NOT_FOUND)",
        409: "Репозиторий уже добавлен (CONFLICT)"
      })
    }
  })
  registry.registerPath({
    ...common,
    method: "get",
    path: ITEM,
    summary: "Репозиторий и последние анализы",
    request: { params: idParam },
    responses: {
      200: json("Репозиторий с 10 последними анализами", repositoryDetail),
      ...errors({ 400: null, 401: null, 403: null, 404: NOT_FOUND })
    }
  })
  registry.registerPath({
    ...common,
    method: "patch",
    path: ITEM,
    summary: "Изменить пороги и настройки",
    description:
      "Порог REVIEW должен быть меньше порога SLOP с учётом уже сохранённых значений. Пишет запись аудита.",
    request: { params: idParam, ...body(updateRepositoryBody) },
    responses: {
      200: json("Обновлённый репозиторий", repositoryItem),
      ...errors({ 400: null, 401: null, 403: null, 404: NOT_FOUND })
    }
  })
  registry.registerPath({
    ...common,
    method: "delete",
    path: ITEM,
    summary: "Удалить репозиторий (admin)",
    request: { params: idParam },
    responses: {
      204: { description: "Удалено" },
      ...errors({
        400: null,
        401: null,
        403: null,
        404: NOT_FOUND,
        409: "У репозитория есть анализы (REPOSITORY_HAS_ANALYSES)"
      })
    }
  })
}
