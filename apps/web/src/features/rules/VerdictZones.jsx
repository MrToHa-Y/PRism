import { DEFAULT_THRESHOLDS } from "@prism/shared"
import styles from "./Rules.module.css"

export function VerdictZones({
  reviewThreshold = DEFAULT_THRESHOLDS.reviewThreshold,
  slopThreshold = DEFAULT_THRESHOLDS.slopThreshold
}) {
  const zones = [
    { key: "clean", label: "CLEAN", from: 0, to: reviewThreshold - 1 },
    { key: "review", label: "REVIEW", from: reviewThreshold, to: slopThreshold - 1 },
    { key: "slop", label: "SLOP", from: slopThreshold, to: 100 }
  ]
  return (
    <div className={styles.zones}>
      <div
        className={styles.zoneBar}
        role="img"
        aria-label={`CLEAN 0–${reviewThreshold - 1}, REVIEW ${reviewThreshold}–${slopThreshold - 1}, SLOP ${slopThreshold}–100`}
      >
        {zones.map((zone) => (
          <span
            key={zone.key}
            className={styles[`zone_${zone.key}`]}
            style={{ flexGrow: zone.to - zone.from + 1 }}
          />
        ))}
      </div>
      <div className={styles.zoneLabels}>
        {zones.map((zone) => (
          <span key={zone.key} style={{ flexGrow: zone.to - zone.from + 1 }}>
            <span className={styles.zoneName}>{zone.label}</span>
            <span className={styles.zoneRange}>
              {zone.from}–{zone.to}
            </span>
          </span>
        ))}
      </div>
    </div>
  )
}

export default VerdictZones
