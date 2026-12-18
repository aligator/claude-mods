const MINUTE = 60_000
const HOUR = 60 * MINUTE
const DAY = 24 * HOUR

/** How long until `resetsAt`, short: `3d 4h`, `2h 13m`, `12m`, `now`. */
export function timeLeft(resetsAt: string | undefined, now: number): string | undefined {
  const at = resetsAt ? Date.parse(resetsAt) : Number.NaN

  if (Number.isNaN(at)) {
    return undefined
  }

  const left = at - now

  if (left < MINUTE) {
    return 'now'
  }

  if (left >= DAY) {
    return `${Math.floor(left / DAY)}d ${Math.floor((left % DAY) / HOUR)}h`
  }

  return left >= HOUR ? `${Math.floor(left / HOUR)}h ${Math.floor((left % HOUR) / MINUTE)}m` : `${Math.floor(left / MINUTE)}m`
}
