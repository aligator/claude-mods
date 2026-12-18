import type { EngineInterface } from 'claude-code'

/**
 * Where pets live: one folder per pet under `<config dir>/pets`, holding its
 * base figure (`pet.json`) and its animation cache (`animations/`).
 */
export async function petsRoot($: EngineInterface): Promise<string> {
  const configDir = await $.env.get('CLAUDE_CONFIG_DIR')
  const home = await $.env.get('HOME')

  return `${configDir ?? `${home ?? '.'}/.claude`}/pets`
}

export const figurePath = (petDir: string) => `${petDir}/pet.json`
export const animationsDir = (petDir: string) => `${petDir}/animations`
export const catalogPath = (petDir: string) => `${animationsDir(petDir)}/index.json`
export const animationPath = (petDir: string, id: string) => `${animationsDir(petDir)}/${id}.json`

/** A folder name from a pet's name. */
export function slugify(name: string): string {
  return (
    name
      .toLowerCase()
      .normalize('NFKD')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 32) || 'pet'
  )
}

/** The parsed JSON at `path`, or undefined when it is missing or no JSON. */
export async function readJson($: EngineInterface, path: string): Promise<unknown> {
  try {
    return JSON.parse(await $.fs.read(path))
  } catch {
    return undefined
  }
}

export async function writeJson($: EngineInterface, path: string, value: unknown): Promise<void> {
  await $.fs.write(path, `${JSON.stringify(value, null, 2)}\n`)
}
