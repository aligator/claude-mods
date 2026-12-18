# claude-pet

A pixel-art companion for [Claude Code](https://claude.com/claude-code), drawn in
terminal half blocks. You describe a pet, the model draws it, and it reacts to
what happens in your session with animations it generates on the fly and caches
(the 20 most used are kept per pet). Its messages are in Norwegian.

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
/plugin install matrix --marketplace aligator/claude-pet
```

## limits

Your 5-hour and weekly usage limits as gradient bars in the status line, with
the time to each reset. `/limits` toggles it; it calls no model. See
[limits/README.md](limits/README.md).

```
/plugin install limits --marketplace aligator/claude-pet
```

## Token use

The pet calls the model on your account, so it costs tokens on top of your
session:

- **Choosing an animation**: a short `haiku` call (up to 300 output tokens) at
  most every 5 seconds, when something happens (a prompt, a tool call, an
  error, a finished turn), unless the same moment repeats.
- **Drawing a new animation**: a `sonnet` call (up to 4,000 output tokens) only
  when no cached animation fits, plus one retry if the drawing barely moves.
  This is most frequent with a new pet, which is nudged towards new drawings
  until it has 10, and becomes rare once its cache (20 animations) has filled.
- **Fidgets** while nothing happens replay cached animations and cost nothing.
- **Drawing a pet**: a `sonnet` call (up to 8,000 output tokens, retried once
  if it fails) for `/pet new`, `/pet look` and `/pet regenerate`, which redraws
  every pet.

`/pet hide` stops the animation calls; `/pet chat 0` only silences its speech.


At the prompt of a terminal session:

```
/plugin install pet --marketplace aligator/claude-pet
```

Answer `y` to add the marketplace, then pick a scope (user is first; press Enter).

From a shell:

```
claude plugin install pet --marketplace aligator/claude-pet
```

In the desktop app, where `/plugin` does not run: click + next to the prompt box,
then Plugins, Add marketplace with `aligator/claude-pet`, then Add plugin.

## License

MIT, see [LICENSE](LICENSE).
