import type { ElementTable, EngineInterface } from 'claude-code'

import { MAX_CACHED_ANIMATIONS } from '../config'
import { DEFAULT_FACING, FACINGS } from '../domain/facing'
import { PLACES, PLACE_KEYS, STROLL_LAYERS } from '../domain/places'
import { getActivePet, getDialog, getSettings } from '../stage/state'
import { previewView } from '../stage/view'
import { Sprite } from '../ui/sprite'
import {
  closeDialog,
  createFromDialog,
  describeAs,
  redrawFromDialog,
  feed,
  flipHidden,
  forgetAll,
  forgetAnimation,
  pat,
  rename,
  setChattiness,
  setPlace,
  setStrollLayer,
  turnTo,
  switchPet,
  typeDraft,
} from './actions'

type Elements = Pick<ElementTable<'terminal'>, 'Box' | 'Text' | 'Button' | 'Select' | 'Input'>

const CHATTINESS = [0, 10, 25, 35, 50, 75, 100]

const check = (isOn: boolean) => (isOn ? '[x]' : '[ ]')

const HINT = 'Tab / pil: neste felt · Enter: lagre feltet · Esc: lukk'

/** The config dialog: the pet, which pet, where it shows, how much it talks, its animations. */
export async function dialogTree($: EngineInterface, elements: Elements) {
  const { Box, Text, Button, Select, Input } = elements
  const pet = await getActivePet($)
  const dialog = await getDialog($)
  const settings = await getSettings($)
  const view = await previewView($)

  if (!pet || !dialog) {
    return <Text dimColor>Laster …</Text>
  }

  const chattiness = [...new Set([...CHATTINESS, settings.chattiness])].sort((one, other) => one - other)
  const animations = [...dialog.catalog].sort((one, other) => other.uses - one.uses)
  const { drafts } = dialog

  return (
    <Box flexDirection="column" gap={1}>
      <Text dimColor>{HINT}</Text>
      {dialog.status && <Text color="yellow">{dialog.status}</Text>}

      <Box flexDirection="row" gap={2}>
        {view && Sprite(elements, view)}
        <Box flexDirection="column" flexGrow={1} gap={1}>
          <Input
            key="name"
            label="Navn"
            submitLabel="Lagre"
            value={drafts.name}
            onInput={text => typeDraft($, 'name', text)}
            onSubmit={text => rename($, text)}
          />
          <Input
            key="personality"
            label="Personlighet"
            submitLabel="Lagre"
            value={drafts.personality}
            onInput={text => typeDraft($, 'personality', text)}
            onSubmit={text => describeAs($, text)}
          />
          <Input
            key="look"
            label="Utseende"
            placeholder="beskriv det, så Enter tegner det på nytt"
            submitLabel="Tegn på nytt"
            value={drafts.look}
            onInput={text => typeDraft($, 'look', text)}
            onSubmit={text => redrawFromDialog($, text)}
          />
          <Select
            key="facing"
            label="Ser mot"
            value={pet.figure.facing ?? DEFAULT_FACING}
            options={Object.entries(FACINGS).map(([value, label]) => ({ value, label }))}
            onSelect={facing => turnTo($, facing)}
          />
          <Box flexDirection="row" gap={1}>
            <Button key="pat" label="Klapp" onPress={() => pat($)} />
            <Button key="feed" label="Mat" onPress={() => feed($)} />
            <Text dimColor wrap="truncate-middle">
              {pet.dir}/pet.json
            </Text>
          </Box>
        </Box>
      </Box>

      <Select
        key="pet"
        label="Bytt til"
        value={pet.slug}
        options={dialog.pets.map(({ slug, name }) => ({ value: slug, label: name }))}
        onSelect={slug => switchPet($, slug)}
      />
      <Box flexDirection="column">
        <Text bold>Nytt kjæledyr</Text>
        <Input
          key="new-name"
          label="Navn"
          placeholder="hva det skal hete"
          submitLabel="Tegn"
          value={drafts.newName}
          onInput={text => typeDraft($, 'newName', text)}
          onSubmit={text => createFromDialog($, 'newName', text)}
        />
        <Input
          key="new-look"
          label="Utseende"
          placeholder="f.eks. en blå axolotl med flosshatt"
          submitLabel="Tegn"
          value={drafts.newLook}
          onInput={text => typeDraft($, 'newLook', text)}
          onSubmit={text => createFromDialog($, 'newLook', text)}
        />
      </Box>

      <Box flexDirection="row" gap={1}>
        <Select
          key="place"
          label="Vises"
          value={settings.place}
          options={PLACE_KEYS.map(place => ({ value: place, label: PLACES[place] }))}
          onSelect={place => setPlace($, place)}
        />
        {settings.place === 'underlay' && (
          <Select
            key="stroll-layer"
            label="Lag"
            value={settings.strollLayer}
            options={Object.entries(STROLL_LAYERS).map(([value, label]) => ({ value, label }))}
            onSelect={layer => setStrollLayer($, layer)}
          />
        )}
        <Button key="hidden" plain onPress={() => flipHidden($, settings.isHidden)}>
          {check(settings.isHidden)} skjult
        </Button>
      </Box>

      <Select
        key="chattiness"
        label="Pratsomhet"
        value={String(settings.chattiness)}
        options={chattiness.map(value => ({ value: String(value), label: `${value} %` }))}
        onSelect={value => setChattiness($, value)}
      />

      <Box flexDirection="column">
        <Text bold>
          Animasjoner {dialog.catalog.length}/{MAX_CACHED_ANIMATIONS}
        </Text>
        {animations.length === 0 && <Text dimColor>Ingen ennå: de tegnes etter hvert som noe skjer.</Text>}
        {animations.map(entry => (
          <Box key={`row-${entry.id}`} flexDirection="row" gap={1}>
            <Text dimColor>{String(entry.uses).padStart(3)}×</Text>
            <Text>{entry.description}</Text>
            <Button key={`forget-${entry.id}`} label="slett" onPress={() => forgetAnimation($, entry.id)} />
          </Box>
        ))}
      </Box>

      <Box flexDirection="row" gap={1}>
        {animations.length > 0 && <Button key="clear" label="Tøm cachen" onPress={() => forgetAll($)} />}
        <Button key="close" label="Lukk" variant="primary" role="dismiss" onPress={() => closeDialog($)} />
      </Box>
    </Box>
  )
}
