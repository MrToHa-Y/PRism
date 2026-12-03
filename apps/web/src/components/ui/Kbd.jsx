import { cx } from "@/lib/cx.js"
import styles from "./Kbd.module.css"

export function Kbd({ children, className }) {
  return <kbd className={cx(styles.kbd, className)}>{children}</kbd>
}

export default Kbd
