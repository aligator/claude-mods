import type { PetFigure } from '../../types'
import { DEFAULT_PERSONALITY, LIMITS } from '../config'

/** A built-in base figure: the first pet's, and what a 0.1 species carries over to. */
export type Template = { label: string; figure: Omit<PetFigure, 'name' | 'personality'> }

export const TEMPLATES = {
  cat: {
    label: 'katt',
    figure: {
      palette: { b: '#f0a040', p: '#ff9eb5', n: '#e0607e', l: '#ffe2b8', e: '#1c1c22' },
      pixels: [
        '.b........b.',
        '.bb......bb.',
        '.bpbbbbbbpb.',
        '.bbbbbbbbbb.',
        'bbbebbbbebbb',
        'bbbebbbbebbb',
        'bbbbbnnbbbbb',
        '.bbbbllbbbb.',
        '..bbbbbbbb..',
        '..ll....ll..',
      ],
    },
  },
  dog: {
    label: 'hund',
    figure: {
      palette: { b: '#d9a86c', d: '#7a4a24', k: '#1c1c22', l: '#f3dcb8', p: '#ff7a8a', e: '#1c1c22' },
      pixels: [
        '..bbbbbbbb..',
        '.dbbbbbbbbd.',
        'ddbbbbbbbbdd',
        'ddbebbbbebdd',
        'ddbebbbbebdd',
        '.dbbbkkbbbd.',
        '..bbbllbbb..',
        '...bbppbb...',
        '..bbbbbbbb..',
        '..ll....ll..',
      ],
    },
  },
  fox: {
    label: 'rev',
    figure: {
      palette: { b: '#f26b1d', w: '#fff4e6', k: '#1c1c22', e: '#1c1c22' },
      pixels: [
        '.k........k.',
        '.bb......bb.',
        '.bbb....bbb.',
        '.bbbbbbbbbb.',
        'bbbebbbbebbb',
        'wbbebbbbebbw',
        'wwwbbbbbbwww',
        '.wwwwkkwwww.',
        '..wwwwwwww..',
        '...bb..bb...',
      ],
    },
  },
  owl: {
    label: 'ugle',
    figure: {
      palette: { b: '#8b5a2b', y: '#ffd23f', o: '#f39c12', l: '#e8cfa6', e: '#1c1c22' },
      pixels: [
        '.b........b.',
        '.bbbbbbbbbb.',
        'bbyyybbyyybb',
        'bbyeybbyeybb',
        'bbyeybbyeybb',
        '.bbbboobbbb.',
        '.bllllllllb.',
        '.bllllllllb.',
        '..bbllllbb..',
        '...oo..oo...',
      ],
    },
  },
  frog: {
    label: 'frosk',
    figure: {
      palette: { b: '#4caf50', l: '#c5e8a0', w: '#ffffff', k: '#1e5a20', e: '#1c1c22' },
      pixels: [
        '..ww....ww..',
        '.weew..weew.',
        '.weewbbweew.',
        '.bbbbbbbbbb.',
        'bbbbbbbbbbbb',
        'bbkkkkkkkkbb',
        'bbbbbbbbbbbb',
        '.bllllllllb.',
        'bb.llllll.bb',
        'bb........bb',
      ],
    },
  },
  penguin: {
    label: 'pingvin',
    figure: {
      palette: { k: '#2c3e50', w: '#f5f7fa', o: '#ff9f1c', e: '#1c1c22' },
      pixels: [
        '...kkkkkk...',
        '..kkkkkkkk..',
        '.kkwwkkwwkk.',
        '.kwewwwwewk.',
        '.kwewoowewk.',
        'kkwwwwwwwwkk',
        'kkwwwwwwwwkk',
        '.kwwwwwwwwk.',
        '..kwwwwwwk..',
        '..oo....oo..',
      ],
    },
  },
  ghost: {
    label: 'spøkelse',
    figure: {
      palette: { b: '#e9ecf5', k: '#5b5f97', e: '#1c1c22' },
      pixels: [
        '...bbbbbb...',
        '..bbbbbbbb..',
        '.bbbbbbbbbb.',
        '.bbebbbbebb.',
        '.bbebbbbebb.',
        '.bbbbkkbbbb.',
        '.bbbbbbbbbb.',
        '.bbbbbbbbbb.',
        '.bbbbbbbbbb.',
        '.b.bb..bb.b.',
      ],
    },
  },
  robot: {
    label: 'robot',
    figure: {
      palette: { b: '#9aa5b1', k: '#323a45', r: '#e74c3c', e: '#4dd8ff' },
      pixels: [
        '.....rr.....',
        '.....kk.....',
        '.bbbbbbbbbb.',
        '.bkkkkkkkkb.',
        '.bkekkkkekb.',
        '.bkekkkkekb.',
        '.bkkkkkkkkb.',
        '.bbbbbbbbbb.',
        '..bbrbbrbb..',
        '..kk....kk..',
      ],
    },
  },
  dragon: {
    label: 'drage',
    figure: {
      palette: { b: '#3fae5a', w: '#f4f1de', k: '#1f5f30', l: '#f7d774', r: '#c0392b', e: '#1c1c22' },
      pixels: [
        '.w........w.',
        '.wb......bw.',
        '..bbbbbbbb..',
        '.bbebbbbebb.',
        '.bbebbbbebb.',
        'bbbbkbbkbbbb',
        '.bbbbbbbbbb.',
        'rr.bllllb.rr',
        'rrrbllllbrrr',
        '...bb..bb...',
      ],
    },
  },
  blob: {
    label: 'blob',
    figure: {
      palette: { b: '#9b59b6', l: '#d7b4f3', k: '#4a235a', e: '#1c1c22' },
      pixels: [
        '....bbbb....',
        '...bblbbb...',
        '..bblbbbbb..',
        '.bbbbbbbbbb.',
        '.bbebbbbebb.',
        'bbbebbbbebbb',
        'bbbbbkkbbbbb',
        'bbbbbbbbbbbb',
        'bbbbbbbbbbbb',
        '.bbbbbbbbbb.',
      ],
    },
  },
} satisfies Record<string, Template>

export type TemplateKey = keyof typeof TEMPLATES

export const TEMPLATE_KEYS = Object.keys(TEMPLATES) as TemplateKey[]

export function findTemplate(query: string): TemplateKey | undefined {
  const wanted = query.trim().toLowerCase()

  return TEMPLATE_KEYS.find(key => key === wanted || TEMPLATES[key].label === wanted)
}

export function figureFromTemplate(name: string, template: TemplateKey, personality = DEFAULT_PERSONALITY): PetFigure {
  const { label, figure } = TEMPLATES[template]
  const { palette, pixels } = figure

  return {
    name: name.trim().slice(0, LIMITS.name),
    personality: personality.slice(0, LIMITS.personality),
    look: label,
    palette: { ...palette },
    pixels: [...pixels],
  }
}
