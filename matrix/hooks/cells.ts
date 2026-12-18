import { GREENS } from './config'
import { trailAt } from './rain'
import type { Rain } from './rain'

/**
 * The rain as a Raster's cells: per cell three little-endian u32, code point,
 * foreground and background, in standard padded base64. A blank is a space on
 * the default background, which the terminal leaves unpainted.
 */

const DEFAULT_COLOR = 0x01000000
const SPACE = 0x20
const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/'

function toBase64(bytes: Uint8Array): string {
  const parts: string[] = []

  for (let index = 0; index < bytes.length; index += 3) {
    const first = bytes[index] ?? 0
    const second = bytes[index + 1] ?? 0
    const third = bytes[index + 2] ?? 0
    const triple = (first << 16) | (second << 8) | third
    const left = bytes.length - index

    parts.push(
      ALPHABET[(triple >> 18) & 63] ?? '',
      ALPHABET[(triple >> 12) & 63] ?? '',
      left > 1 ? (ALPHABET[(triple >> 6) & 63] ?? '') : '=',
      left > 2 ? (ALPHABET[triple & 63] ?? '') : '=',
    )
  }

  return parts.join('')
}

function encode(words: Uint32Array): string {
  return toBase64(new Uint8Array(words.buffer, words.byteOffset, words.byteLength))
}

export function rainCells(rain: Rain): string {
  const words = new Uint32Array(rain.columns * rain.rows * 3)

  for (let row = 0; row < rain.rows; row += 1) {
    for (let column = 0; column < rain.columns; column += 1) {
      const cell = row * rain.columns + column
      const share = trailAt(rain, column, row)
      const green = share === undefined ? undefined : GREENS[Math.floor(share * GREENS.length)]

      words[cell * 3] = green === undefined ? SPACE : (rain.glyphs[cell] ?? SPACE)
      words[cell * 3 + 1] = green ?? DEFAULT_COLOR
      words[cell * 3 + 2] = DEFAULT_COLOR
    }
  }

  return encode(words)
}

/** Every cell blank: the rain switched off without taking the layer down. */
export function blankCells(columns: number, rows: number): string {
  const words = new Uint32Array(columns * rows * 3)

  for (let cell = 0; cell < columns * rows; cell += 1) {
    words[cell * 3] = SPACE
    words[cell * 3 + 1] = DEFAULT_COLOR
    words[cell * 3 + 2] = DEFAULT_COLOR
  }

  return encode(words)
}
