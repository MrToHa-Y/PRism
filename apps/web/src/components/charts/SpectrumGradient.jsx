import { SPECTRUM_STOPS } from "./chartTheme.js"

export function SpectrumGradient({ id, vertical = false, opacity = 1 }) {
  return (
    <linearGradient id={id} x1="0" y1="0" x2={vertical ? "0" : "1"} y2={vertical ? "1" : "0"}>
      {SPECTRUM_STOPS.map((color, index) => (
        <stop
          key={color}
          offset={index / (SPECTRUM_STOPS.length - 1)}
          stopColor={color}
          stopOpacity={opacity}
        />
      ))}
    </linearGradient>
  )
}

export default SpectrumGradient
