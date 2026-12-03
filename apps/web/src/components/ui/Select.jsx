import { Check, ChevronDown, Search } from "lucide-react"
import { useEffect, useId, useMemo, useRef, useState } from "react"
import { createPortal } from "react-dom"
import { useFloating } from "@/hooks/useFloating.js"
import { cx } from "@/lib/cx.js"
import { describedBy, Field } from "./Field.jsx"
import styles from "./Select.module.css"

const SEARCH_THRESHOLD = 8

export function Select({
  id,
  label,
  hint,
  error,
  options,
  value,
  onChange,
  multiple = false,
  placeholder = "Выберите",
  size = "md",
  disabled = false,
  className
}) {
  const autoId = useId()
  const selectId = id ?? autoId
  const listId = `${selectId}-list`
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState("")
  const [active, setActive] = useState(0)
  const anchorRef = useRef(null)
  const floatingRef = useRef(null)
  const searchRef = useRef(null)
  const position = useFloating(anchorRef, floatingRef, open, "bottom-start")
  const selected = useMemo(
    () => (multiple ? new Set(value ?? []) : new Set([value])),
    [multiple, value]
  )
  const searchable = options.length > SEARCH_THRESHOLD

  const visible = useMemo(() => {
    const needle = query.trim().toLowerCase()
    return needle
      ? options.filter((option) => option.label.toLowerCase().includes(needle))
      : options
  }, [options, query])

  const summary = useMemo(() => {
    const chosen = options.filter((option) => selected.has(option.value))
    if (!chosen.length) {
      return null
    }
    if (!multiple || chosen.length === 1) {
      return chosen[0].label
    }
    return `${chosen[0].label} +${chosen.length - 1}`
  }, [options, selected, multiple])

  useEffect(() => {
    if (!open) {
      setQuery("")
      return undefined
    }
    const index = Math.max(
      0,
      options.findIndex((option) => selected.has(option.value))
    )
    setActive(index)
    const onPointer = (event) => {
      if (
        !floatingRef.current?.contains(event.target) &&
        !anchorRef.current?.contains(event.target)
      ) {
        setOpen(false)
      }
    }
    document.addEventListener("pointerdown", onPointer)
    return () => document.removeEventListener("pointerdown", onPointer)
  }, [open, options, selected])

  useEffect(() => {
    if (open && position && searchable) {
      searchRef.current?.focus()
    }
  }, [open, position, searchable])

  useEffect(() => {
    floatingRef.current
      ?.querySelector(`[data-index="${active}"]`)
      ?.scrollIntoView?.({ block: "nearest" })
  }, [active])

  const choose = (option) => {
    if (!option || option.disabled) {
      return
    }
    if (multiple) {
      const next = new Set(selected)
      if (next.has(option.value)) {
        next.delete(option.value)
      } else {
        next.add(option.value)
      }
      onChange(options.filter((item) => next.has(item.value)).map((item) => item.value))
      return
    }
    onChange(option.value)
    setOpen(false)
    anchorRef.current?.focus()
  }

  const onKeyDown = (event) => {
    if (!open) {
      if (["ArrowDown", "ArrowUp", "Enter", " "].includes(event.key)) {
        event.preventDefault()
        setOpen(true)
      }
      return
    }
    if (event.key === "ArrowDown") {
      event.preventDefault()
      setActive((index) => Math.min(index + 1, visible.length - 1))
    } else if (event.key === "ArrowUp") {
      event.preventDefault()
      setActive((index) => Math.max(index - 1, 0))
    } else if (event.key === "Enter" || (event.key === " " && !searchable)) {
      event.preventDefault()
      choose(visible[active])
    } else if (event.key === "Escape" || event.key === "Tab") {
      setOpen(false)
      if (event.key === "Escape") {
        anchorRef.current?.focus()
      }
    }
  }

  return (
    <Field id={selectId} label={label} hint={hint} error={error} className={className}>
      <button
        ref={anchorRef}
        id={selectId}
        type="button"
        role="combobox"
        aria-expanded={open}
        aria-controls={listId}
        aria-haspopup="listbox"
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy(selectId, { error, hint })}
        aria-activedescendant={open && visible[active] ? `${listId}-${active}` : undefined}
        disabled={disabled}
        className={cx(
          styles.trigger,
          styles[size],
          "ring",
          error && styles.invalid,
          open && styles.open
        )}
        onClick={() => setOpen((current) => !current)}
        onKeyDown={onKeyDown}
      >
        <span className={cx(styles.value, !summary && styles.placeholder)}>
          {summary ?? placeholder}
        </span>
        <ChevronDown size={16} strokeWidth={1.5} className={styles.chevron} aria-hidden="true" />
      </button>
      {open
        ? createPortal(
            <div
              ref={floatingRef}
              className={styles.menu}
              style={{
                top: position?.top ?? -9999,
                left: position?.left ?? -9999,
                minWidth: anchorRef.current?.offsetWidth,
                visibility: position ? "visible" : "hidden"
              }}
            >
              {searchable ? (
                <div className={styles.search}>
                  <Search size={16} strokeWidth={1.5} aria-hidden="true" />
                  <input
                    ref={searchRef}
                    value={query}
                    onChange={(event) => {
                      setQuery(event.target.value)
                      setActive(0)
                    }}
                    onKeyDown={onKeyDown}
                    placeholder="Найти"
                    aria-label="Поиск по вариантам"
                    aria-controls={listId}
                  />
                </div>
              ) : null}
              <ul
                id={listId}
                role="listbox"
                aria-multiselectable={multiple || undefined}
                className={styles.list}
              >
                {visible.map((option, index) => {
                  const isSelected = selected.has(option.value)
                  return (
                    <li
                      key={String(option.value)}
                      id={`${listId}-${index}`}
                      data-index={index}
                      role="option"
                      aria-selected={isSelected}
                      aria-disabled={option.disabled || undefined}
                      className={cx(
                        styles.option,
                        index === active && styles.active,
                        option.disabled && styles.optionDisabled
                      )}
                      onPointerEnter={() => setActive(index)}
                      onPointerDown={(event) => event.preventDefault()}
                      onClick={() => choose(option)}
                    >
                      {option.icon ? (
                        <span className={styles.optionIcon}>{option.icon}</span>
                      ) : null}
                      <span className={styles.optionLabel}>{option.label}</span>
                      {isSelected ? (
                        <Check size={16} strokeWidth={1.75} aria-hidden="true" />
                      ) : null}
                    </li>
                  )
                })}
                {!visible.length ? <li className={styles.empty}>Ничего не найдено</li> : null}
              </ul>
            </div>,
            document.body
          )
        : null}
    </Field>
  )
}

export default Select
