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

`/pet redraw <change>` adjusts the drawing the pet has instead, such as
`/pet redraw with a red scarf`: the designer gets every pixel and color of it
and changes only what you ask, keeping the rest. The change is added to its
`look`, so a later full redraw keeps it. `/pet redraw` with nothing after it
draws the active pet anew from its description.

A figure says which way it looks (`facing`: `left`, `right`, `front`); strolling,
it is mirrored only to walk against that, never when it faces the viewer. For a
figure seen from the side the designer may draw a `walk` cycle of 2 to 4
frames, shown while it strolls; one facing the viewer never has one.
`/pet facing <way>` sets the way by hand; `/pet regenerate` draws every pet
again from its description, giving each a facing and, seen from the side, maybe a walk.

## Animations

Each moment of the session (a greeting, a prompt, a tool call, an error, a
finished turn, a pat, a treat, a long quiet) is answered with an animation
drawn for that kind of moment, picked from the cache with no model call, never
the one just played while there is another.

- **Drawing**: a kind of moment with fewer than 3 animations gets a new one
  drawn by `sonnet` in the background, from what is going on, the pet's figure
  and its personality, told to do something sensible in character that reads
  in a tiny sprite, and different from what it already does in such moments.
  A kind with none plays the new one as soon as it is drawn.
- **Fresh ones**: once a kind has 3, at most every 15 minutes a new drawing
  replaces its most played animation.
- **Plain motion**: a drawing in which less than 8% of the figure changes from
  frame to frame is asked for once more, then dropped.
- **Lasting moments**: an animation for a turn at work, or for sleep, plays on
  until the turn ends or the pet wakes (10 minutes at most).
- **Fidgets**: while nothing happens, every 30 to 90 seconds the pet plays one
  of its calm animations again. This asks no model.
- **Speech**: a short remark from `haiku`, asked for only when the pet's
  chattiness (`/pet chat`) says it speaks. It shows in a bubble beside the
  prompt, in the band and in the pane; the strolling pet does not speak.

The cache keeps 24 animations; past that, the least used goes first.
`/pet animations` lists them, `/pet clear` empties the cache.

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

Choosing an animation costs nothing. Drawing one is a `sonnet` call: about 24
per pet while each kind of moment fills up to 3, then at most one every 15
minutes. A remark is a short `haiku` call, as often as `/pet chat` says;
drawing a pet is one larger `sonnet` call. `/pet hide` stops the calls. See
the top-level README for the numbers.
