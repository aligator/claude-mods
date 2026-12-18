# claude-mods

A pixel-art companion for [Claude Code](https://claude.com/claude-code), drawn in
terminal half blocks. You describe a pet, the model draws it, and it reacts to
what happens in your session with animations it generates on the fly and caches
(up to 24 per pet).

- `/pet` opens the settings: name, personality, look, which way it faces, where
  it shows (beside the prompt, a band, a pane, before replies, in the spinner,
  or strolling behind or in front of the text), and how much it talks.
- `/pet new <name> <what it looks like>` draws a new pet from a description.
- `/pet help` lists every command.

Pets live in `~/.claude/pets/<name>/`: `pet.json` (the base figure) and
`animations/` (the cache). See [pet/README.md](pet/README.md) for the details.

## matrix

Also in this marketplace: dimmed falling-code rain behind the chat history,
for the fullscreen layout. `/matrix` toggles it; it calls no model. See
[matrix/README.md](matrix/README.md).

```
/plugin install matrix --marketplace aligator/claude-mods
```

## limits

Your 5-hour and weekly usage limits as gradient bars in the status line, with
the time to each reset. `/limits` toggles it; it calls no model. See
[limits/README.md](limits/README.md).

```
/plugin install limits --marketplace aligator/claude-mods
```

## Token use

The pet calls the model on your account, so it costs tokens on top of your
session:

- **Choosing an animation**: no model call; the pet picks from its cache.
- **Drawing a new animation**: a `sonnet` call (up to 4,000 output tokens, one
  retry if the drawing barely moves). Each kind of moment gets 3, about 24 per
  pet, drawn as those moments come up; after that at most one fresh animation
  every 15 minutes.
- **Speech**: a short `haiku` call (up to 100 output tokens) only when the pet
  speaks, as often as `/pet chat` says (35% of moments by default).
- **Drawing a pet**: a `sonnet` call (up to 8,000 output tokens, retried once
  if it fails) for `/pet new`, `/pet look`, `/pet redraw` and `/pet regenerate`,
  which redraws every pet.

`/pet hide` stops all calls; `/pet chat 0` stops the speech calls.


At the prompt of a terminal session:

```
/plugin install pet --marketplace aligator/claude-mods
```

Answer `y` to add the marketplace, then pick a scope (user is first; press Enter).

From a shell:

```
claude plugin install pet --marketplace aligator/claude-mods
```

In the desktop app, where `/plugin` does not run: click + next to the prompt box,
then Plugins, Add marketplace with `aligator/claude-mods`, then Add plugin.

## License

MIT, see [LICENSE](LICENSE).
