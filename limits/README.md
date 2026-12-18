# limits

Your Claude subscription's two usage limits, the 5-hour window and the weekly
one, as gradient bars in the status line under the prompt:

```
5h ▰▰▰▰▰▰▰▰▰▱▱▱▱▱▱▱▱▱▱▱  43%  ↻ 2h 15m ┊ 7d ▰▰▰▰▱▱▱▱▱▱▱▱▱▱▱▱▱▱▱▱  18%  ↻ 3d 4h
```

- Each bar is a row of slanted segments, `▰` used and `▱` free. Each used
  segment takes its color from where it stands on a green, amber, red
  gradient, so a bar near its end runs into red; the percent is in the color
  the bar has reached. Any use at all shows one segment.
- The figures are the ones the last API response reported, updated as each
  response comes in; the countdowns move on every 30 seconds.
- On a narrow window the two bars stack, one a row, where the status line has
  the rows; otherwise the bars get shorter.
- A `statusLine` command your settings name keeps its line; the bars go under it.
- `/limits` toggles the bars; `/limits on` and `/limits off` set it. The choice
  is kept for the next session.

Nothing shows before the first response of a session, or off a subscription,
where the API reports no limits. It calls no model and costs no tokens.
