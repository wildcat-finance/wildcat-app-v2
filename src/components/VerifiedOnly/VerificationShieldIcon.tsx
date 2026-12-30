import { useId } from "react"

import { COLORS } from "@/theme/colors"

const SHIELD_PATH =
  "M6 0.75C7.18069 1.59976 8.57474 2.17043 10.0869 2.36621C10.3535 3.09154 10.5 3.87547 10.5 4.69336C10.4998 7.63192 8.62123 10.1309 6 11.0576C3.37877 10.1309 1.50021 7.63192 1.5 4.69336C1.50003 3.87559 1.64564 3.09145 1.91211 2.36621C3.42465 2.17055 4.81906 1.59994 6 0.75Z"

const TICK_PATH = "M4 5.5L5.33333 7L8 4"

type ShieldStop = { color: string; opacity?: number }

const SHIELD_TONES: Record<
  "blue" | "yellow" | "light" | "soft" | "muted" | "white",
  { size: number; tick: string; stops: [ShieldStop, ShieldStop] }
> = {
  blue: {
    size: 12,
    tick: COLORS.white,
    stops: [{ color: COLORS.blueRibbon }, { color: "#8CA1EE" }],
  },
  yellow: {
    size: 12,
    tick: COLORS.white,
    stops: [{ color: COLORS.galliano }, { color: "#E9CD74" }],
  },
  light: {
    size: 8,
    tick: COLORS.white,
    stops: [{ color: "#E8EDFF" }, { color: COLORS.white, opacity: 0.3 }],
  },
  soft: {
    size: 8,
    tick: COLORS.white,
    stops: [
      { color: "#E8EDFF", opacity: 0.8 },
      { color: COLORS.white, opacity: 0.1 },
    ],
  },
  muted: {
    size: 12,
    tick: COLORS.santasGrey,
    stops: [
      { color: COLORS.manate, opacity: 0.5 },
      { color: COLORS.manate, opacity: 0.2 },
    ],
  },
  white: {
    size: 16,
    tick: COLORS.white,
    stops: [
      { color: COLORS.white, opacity: 0.8 },
      { color: COLORS.white, opacity: 0.2 },
    ],
  },
}

export type VerificationShieldTone = keyof typeof SHIELD_TONES

export const VerificationShieldIcon = ({
  tone,
  size: sizeOverride,
}: {
  tone: VerificationShieldTone
  size?: number
}) => {
  const gradientId = `verification-shield-${useId().replace(/:/g, "")}`
  const { size: toneSize, tick, stops } = SHIELD_TONES[tone]
  const size = sizeOverride ?? toneSize

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 12 12"
      fill="none"
      aria-hidden="true"
      focusable="false"
      style={{ display: "block", flexShrink: 0 }}
    >
      <path d={SHIELD_PATH} fill={`url(#${gradientId})`} />
      <path d={TICK_PATH} stroke={tick} />
      <path d={TICK_PATH} stroke={tick} />
      <defs>
        <linearGradient
          id={gradientId}
          x1="1"
          y1="1"
          x2="7.5"
          y2="11"
          gradientUnits="userSpaceOnUse"
        >
          {stops.map(({ color, opacity }, index) => (
            <stop
              key={color + String(index)}
              offset={index}
              stopColor={color}
              stopOpacity={opacity}
            />
          ))}
        </linearGradient>
      </defs>
    </svg>
  )
}
