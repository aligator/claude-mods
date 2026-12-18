# matrix

Dimmed falling-code rain behind the chat history, in Claude Code's fullscreen
layout (`"tui": "fullscreen"`).

- `/matrix` toggles it; `/matrix on` and `/matrix off` set it. The choice is
  kept for the next session.
- It falls faster while the model works, and calmly while it waits for you.
- The chat always wins: the rain shows only in blank cells, never on text,
  borders or highlights, and is hidden while a dialog or question is open.

It is one Raster under the window, drawn once and then repainted ten times a
second with `$.ui.blit`, so the chat in front is never redrawn for it. It
calls no model and costs no tokens.

Colors, speed and trail length are in `hooks/config.ts`.
