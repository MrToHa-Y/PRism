import { useQueryClient } from "@tanstack/react-query"
import { createContext, useCallback, useEffect, useMemo, useState } from "react"
import * as authApi from "@/api/auth.js"
import { onAuthFailure, onSessionRefreshed, refreshSession, setAccessToken } from "@/api/client.js"
import { useConfig } from "@/hooks/useConfig.js"

export const AuthContext = createContext(null)

export const RESTORE_RETRY_DELAYS_MS = [1000, 2000, 3000, 5000, 5000, 5000]

const GUEST = { status: "guest", user: null, expired: false }

export function AuthProvider({ children }) {
  const queryClient = useQueryClient()
  const { flags, isLoading: configLoading } = useConfig()
  const [state, setState] = useState({ status: "loading", user: null, expired: false })
  const [serverDown, setServerDown] = useState(false)

  const startSession = useCallback((session) => {
    setAccessToken(session.accessToken)
    setState({ status: "authenticated", user: session.user, expired: false })
    return session.user
  }, [])

  useEffect(() => {
    if (configLoading) {
      return undefined
    }
    let active = true
    let timer = null
    const settle = (next) => {
      if (active) {
        setState((current) => (current.status === "loading" ? next : current))
      }
    }
    if (!flags.AUTH_REFRESH) {
      settle(GUEST)
      return undefined
    }
    const attempt = (index) => {
      refreshSession()
        .then((session) => {
          if (active) {
            setServerDown(false)
          }
          settle(session ? { status: "authenticated", user: session.user, expired: false } : GUEST)
        })
        .catch(() => {
          if (!active) {
            return
          }
          setServerDown(true)
          if (index >= RESTORE_RETRY_DELAYS_MS.length) {
            settle(GUEST)
            return
          }
          timer = setTimeout(() => attempt(index + 1), RESTORE_RETRY_DELAYS_MS[index])
        })
    }
    attempt(0)
    return () => {
      active = false
      clearTimeout(timer)
    }
  }, [configLoading, flags.AUTH_REFRESH])

  useEffect(() => {
    const offRefresh = onSessionRefreshed((session) => {
      setState((current) =>
        current.status === "authenticated" ? { ...current, user: session.user } : current
      )
    })
    const offFailure = onAuthFailure(() => {
      queryClient.clear()
      setState((current) => ({
        status: "guest",
        user: null,
        expired: current.status === "authenticated"
      }))
    })
    return () => {
      offRefresh()
      offFailure()
    }
  }, [queryClient])

  const login = useCallback(
    async (credentials) => startSession(await authApi.login(credentials)),
    [startSession]
  )

  const demoLogin = useCallback(async () => startSession(await authApi.demoLogin()), [startSession])

  const register = useCallback(
    async (body) => {
      await authApi.register(body)
      return startSession(await authApi.login({ email: body.email, password: body.password }))
    },
    [startSession]
  )

  const logout = useCallback(async () => {
    await authApi.logout().catch(() => null)
    setAccessToken(null)
    queryClient.clear()
    setState({ status: "guest", user: null, expired: false, signedOut: true })
  }, [queryClient])

  const updateUser = useCallback((user) => {
    setState((current) =>
      current.user ? { ...current, user: { ...current.user, ...user } } : current
    )
  }, [])

  const value = useMemo(
    () => ({
      ...state,
      serverDown,
      isAdmin: state.user?.role === "ADMIN",
      login,
      demoLogin,
      register,
      logout,
      updateUser
    }),
    [state, serverDown, login, demoLogin, register, logout, updateUser]
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
