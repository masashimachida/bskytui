export type CommandName =
  | 'reply' | 'quote' | 'like' | 'rp' | 'delete' | 'thread' | 'profile'
  | 'follow' | 'mute' | 'block' | 'open' | 'web' | 'img'
  | 'tl' | 'notif' | 'feed' | 'back' | 'help' | 'logout' | 'quit' | 'exit' | 'refresh'

export type ParsedInput =
  | { type: 'post'; text: string }
  | { type: 'command'; name: CommandName; id?: string; text?: string; arg?: string }
  | { type: 'error'; message: string }

export const ID_WITH_TEXT: CommandName[] = ['reply', 'quote']
export const ID_ONLY: CommandName[] = ['like', 'rp', 'delete', 'thread', 'open', 'web', 'img']
export const OPTIONAL_ARG: CommandName[] = ['profile', 'feed']
// よく使うコマンドの短縮形
export const ALIASES: Record<string, CommandName> = { r: 'reply', q: 'quote', l: 'like', t: 'thread', p: 'profile' }

const NO_ARG: CommandName[] = ['tl', 'notif', 'back', 'help', 'logout', 'quit', 'exit', 'refresh', 'follow', 'mute', 'block']

export function parseInput(raw: string): ParsedInput {
  const trimmed = raw.trim()
  // 何も入れずにEnterしたら、表示中の流れを更新する(/refreshの短縮)
  if (!trimmed) return { type: 'command', name: 'refresh' }
  if (trimmed.startsWith('//')) return { type: 'post', text: trimmed.slice(1) }
  if (!trimmed.startsWith('/')) return { type: 'post', text: trimmed }

  const match = /^\/(\S+)\s*([\s\S]*)$/.exec(trimmed)!
  const typedName = match[1]
  const lowered = typedName.toLowerCase()
  const name = (ALIASES[lowered] ?? lowered) as CommandName
  const rest = match[2].trim()

  if (ID_WITH_TEXT.includes(name)) {
    const m = /^(\S+)\s*([\s\S]*)$/.exec(rest)
    if (!m) return { type: 'error', message: `IDを指定してください: /${name} ID 本文` }
    if (!m[2].trim()) return { type: 'error', message: `本文がありません: /${name} ID 本文` }
    return { type: 'command', name, id: m[1], text: m[2].trim() }
  }
  if (ID_ONLY.includes(name)) {
    const id = rest.split(/\s+/)[0]
    if (!id) return { type: 'error', message: `IDを指定してください: /${name} ID` }
    return { type: 'command', name, id }
  }
  if (OPTIONAL_ARG.includes(name)) {
    return rest ? { type: 'command', name, arg: rest } : { type: 'command', name }
  }
  if (NO_ARG.includes(name)) return { type: 'command', name }
  return { type: 'error', message: `不明なコマンド: /${typedName} — /help で一覧` }
}
