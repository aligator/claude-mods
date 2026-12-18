/** One usage window as the bars show it. */
export type LimitWindow = {
  /** `five_hour`, `seven_day`, or a gateway's `spend_limit`. */
  kind: string
  /** 0 to 100, past 100 on an exceeded spend limit. */
  percentUsed: number
  /** When it resets, as an ISO 8601 timestamp. */
  resetsAt?: string
}

declare module 'claude-code' {
  interface PluginState {
    limits: {
      /** The windows the last response reported; empty before the first or off a subscription. */
      windows: LimitWindow[]
      /** The clock as last ticked, so the countdowns move on between readings. */
      now: number
      isHidden: boolean
    }
  }
}
