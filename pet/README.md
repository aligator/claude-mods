# pet

A pixel-art pet, drawn in half blocks: one cell holds two pixels, the upper as
the foreground color and the lower as the background.

`/pet` opens its settings: a preview, its name and personality, which pet, a new pet from a description,
where it shows, how much it talks, and its cached animations.

## Where it shows

It shows at one place, chosen in the dialog or with `/pet place <place>`:

| place | where |
| --- | --- |
| `beside` | floating above the prompt's right end (fullscreen; else the band stands in) |
| `band` | the band above the prompt |
| `pane` | a pane of its own beside the transcript |
| `reply` | a small avatar in front of each reply |
| `spinner` | a small animated pet in front of the spinner while Claude works |
| `underlay` | strolling through the window's blank background (fullscreen) |

## A pet is a folder

```
~/.claude/pets/<pet>/
  pet.json              the base figure: name, personality, palette, pixels
  animations/
    index.json          the cache's catalog: description, tags, uses, last use
    <id>.json           one generated animation: fps, loops, extra colors, frames
```

`pet.json` is the one file to write by hand:

```json
{
  "name": "Pixel",
  "personality": "curious, a bit cheeky",
  "palette": { "b": "#f0a040", "e": "#1c1c22" },
  "pixels": [".b..b.", "bbbbbb", "bebbeb", "bbbbbb"]
}
```

Each character of `pixels` is a palette key, `.` is transparent; up to 24 x 20
pixels. A new pet is drawn from a description: in the dialog (name and look,
then Enter) or with `/pet new <name> <what it looks like>`. The designer
(`sonnet`) draws a 16 x 12 figure and proposes a personality; both stay yours
to edit. `/pet look <what it looks like>`, or the dialog's look field,
draws the active pet anew: name and personality stay, its cached animations
go, as they were drawn from the old figure. `pet.json` keeps the description
as `look`, and every new animation is told it.

A figure says which way it looks (`facing`: `left`, `right`, `front`); strolling,
it is mirrored only to walk against that, never when it faces the viewer. For a
figure seen from the side the designer may draw a `walk` cycle of 2 to 4
frames, shown while it strolls; one facing the viewer never has one.
`/pet facing <way>` sets the way by hand; `/pet regenerate` draws every pet
again from its own drawing, giving each a facing and, seen from the side, maybe a walk.

## Animations

Each moment of the session (a prompt, a tool call, an error, a finished turn,
a pat, a long quiet) goes to the director. The selector (`haiku`) picks the
cached animation that fits, or briefs a new one; the generator (`sonnet`) draws
it from the base figure and the moment's context. The cache keeps 20; past
that, the least used animation goes first, the longest unused among equals.
`/pet animations` lists them, `/pet clear` empties the cache.

- **Variety**: the animation just played is never offered again at once, and
  while a pet has fewer than 10 animations the selector leans towards new ones.
- **Plain motion**: a drawing in which less than 8% of the figure changes from
  frame to frame is asked for once more, then dropped.
- **Lasting moments**: an animation for a turn at work, or for sleep, plays on
  until the turn ends or the pet wakes (10 minutes at most).
- **Fidgets**: while nothing happens, every 30 to 90 seconds the pet plays one
  of its cached animations, never a sleepy one while awake. This asks no model.

## Code

- `hooks/register.tsx`: wiring of events, clock, command and drawing
- `hooks/director/`: moments from events, the selector and generator prompts, the director
- `hooks/domain/`: pixel grids, half-block rasterizing, animations, templates
- `hooks/storage/`: pet folders, the animation cache, settings
- `hooks/stage/`: the session state (its one owner), the player, the view
- `hooks/ui/`: the sprite and each place's drawing
- `hooks/dialog/`: the settings dialog's drawing and actions
- `hooks/commands.ts`, `hooks/activation.ts`

## Token use

Each moment costs a short `haiku` call to pick an animation (at most every 5
seconds), and a `sonnet` call when none fits; drawing a pet is one larger
`sonnet` call; fidgets cost nothing. A full cache makes new drawings rare; `/pet hide` stops the
calls. See the top-level README for the numbers.
