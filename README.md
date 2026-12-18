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

## Install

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
