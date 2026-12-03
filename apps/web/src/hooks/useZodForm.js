import { useCallback, useRef, useState } from "react"

function issuesToErrors(issues) {
  const errors = {}
  for (const issue of issues) {
    const key = issue.path.join(".") || "_form"
    if (!errors[key]) {
      errors[key] = issue.message
    }
  }
  return errors
}

export function useZodForm(schema, initialValues) {
  const [values, setValues] = useState(initialValues)
  const [errors, setErrors] = useState({})
  const [touched, setTouched] = useState({})
  const [submitting, setSubmitting] = useState(false)
  const valuesRef = useRef(values)
  valuesRef.current = values

  const validateField = useCallback(
    (name, nextValues) => {
      const result = schema.safeParse(nextValues)
      const fieldErrors = result.success ? {} : issuesToErrors(result.error.issues)
      setErrors((current) => {
        const next = { ...current }
        if (fieldErrors[name]) {
          next[name] = fieldErrors[name]
        } else {
          delete next[name]
        }
        delete next._form
        return next
      })
    },
    [schema]
  )

  const setField = useCallback(
    (name, value) => {
      const nextValues = { ...valuesRef.current, [name]: value }
      valuesRef.current = nextValues
      setValues(nextValues)
      if (touched[name]) {
        validateField(name, nextValues)
      }
    },
    [touched, validateField]
  )

  const handleBlur = useCallback(
    (name) => {
      setTouched((current) => ({ ...current, [name]: true }))
      if (valuesRef.current[name] !== "") {
        validateField(name, valuesRef.current)
      }
    },
    [validateField]
  )

  const handleSubmit = useCallback(
    (onValid) => async (event) => {
      event?.preventDefault?.()
      const result = schema.safeParse(valuesRef.current)
      setTouched(Object.fromEntries(Object.keys(valuesRef.current).map((key) => [key, true])))
      if (!result.success) {
        setErrors(issuesToErrors(result.error.issues))
        return
      }
      setErrors({})
      setSubmitting(true)
      try {
        await onValid(result.data)
      } finally {
        setSubmitting(false)
      }
    },
    [schema]
  )

  const setServerErrors = useCallback((error) => {
    if (error?.code !== "VALIDATION_ERROR" || !error.details?.length) {
      return false
    }
    const mapped = {}
    for (const detail of error.details) {
      const key = String(detail.path ?? "").replace(/^body\./, "") || "_form"
      if (!mapped[key]) {
        mapped[key] = detail.message
      }
    }
    setErrors(mapped)
    return true
  }, [])

  const setFieldError = useCallback((name, message) => {
    setErrors((current) => ({ ...current, [name]: message }))
  }, [])

  const field = useCallback(
    (name) => ({
      name,
      value: values[name] ?? "",
      error: errors[name],
      onChange: (event) => setField(name, event.target.value),
      onBlur: () => handleBlur(name)
    }),
    [values, errors, setField, handleBlur]
  )

  return {
    values,
    errors,
    touched,
    submitting,
    setField,
    handleBlur,
    handleSubmit,
    setServerErrors,
    setFieldError,
    field
  }
}
