import { ALIASES, ID_ONLY, ID_WITH_TEXT, OPTIONAL_ARG } from './parse-input.js'
import type { IdTarget } from './typable-map.js'
import type { CommandName } from './parse-input.js'

// 補完候補の並び順。よく使うものを先に置く
const COMMAND_ORDER: CommandName[] = [
  'reply', 'quote', 'like', 'rp', 'thread', 'profile', 'img', 'tl', 'notif', 'feed', 'back', 'refresh',
  'open', 'web', 'delete', 'follow', 'mute', 'block', 'help', 'logout', 'exit', 'quit',
]

// Tabで切り替えている最中の状態。valueは直前に補完した入力内容(これと違えば打ち直されたとみなす)
export interface CompletionState {
  candidates: CommandName[]
  index: number
  value: string
}

// 「/」に続けてコマンド名を打っている途中なら、その文字で始まるコマンドを返す
export function commandCandidates(value: string): CommandName[] {
  const match = /^\/([a-zA-Z]*)$/.exec(value)
  if (!match) return []
  const prefix = match[1].toLowerCase()
  const hits = COMMAND_ORDER.filter((name) => name.startsWith(prefix))
  // 短縮形と同じ文字なら、そのコマンドを先頭に(/r → /reply)
  const alias = ALIASES[prefix]
  if (alias && hits.includes(alias)) return [alias, ...hits.filter((name) => name !== alias)]
  return hits
}

function completed(name: CommandName): string {
  return `/${name} `
}

// Tabが押されたときの入力内容。補完した直後に続けて押されたら次の候補へ進む
export function nextCompletion(
  value: string,
  state: CompletionState | null,
): { value: string; state: CompletionState } | undefined {
  if (state && value === state.value) {
    const index = (state.index + 1) % state.candidates.length
    const next = completed(state.candidates[index])
    return { value: next, state: { candidates: state.candidates, index, value: next } }
  }
  const candidates = commandCandidates(value)
  if (candidates.length === 0) return undefined
  const next = completed(candidates[0])
  return { value: next, state: { candidates, index: 0, value: next } }
}

// 入力欄の下のヒント行に出す候補。候補がなければundefined(通常のヒントを出す)
export function completionHint(value: string, state: CompletionState | null): string | undefined {
  if (state && value === state.value) {
    const list = state.candidates.map((name, i) => (i === state.index ? `[/${name}]` : `/${name}`)).join(' ')
    return `Tab:次の候補  ${list}`
  }
  const candidates = commandCandidates(value)
  if (candidates.length === 0) return undefined
  return `Tab:補完  ${candidates.map((name) => `/${name}`).join(' ')}`
}

// 候補が1つに絞れたとき、打った文字の続き(入力欄に薄く出す)。Tabで確定する
export function completionSuffix(value: string, state: CompletionState | null): string | undefined {
  if (state && value === state.value) return undefined
  const candidates = commandCandidates(value)
  if (candidates.length !== 1) return undefined
  const suffix = candidates[0].slice(value.length - 1)
  return suffix === '' ? undefined : suffix
}

export interface IdEntry {
  id: string
  kind: IdTarget['kind']
}

// コマンドごとに、指定できるIDの種類
function idKindsFor(name: CommandName): IdTarget['kind'][] | undefined {
  if (name === 'feed') return ['feed']
  if (name === 'profile') return ['post', 'user']
  if (ID_WITH_TEXT.includes(name) || ID_ONLY.includes(name)) return ['post']
  if (OPTIONAL_ARG.includes(name)) return ['post', 'user']
  return undefined
}

// 「/コマンド ID途中」まで打っていて、候補のIDが1つに絞れたらそのIDを返す
function narrowedId(value: string, ids: IdEntry[]): { typed: string; id: string } | undefined {
  const match = /^\/([a-zA-Z]+) +([a-zA-Z]+)$/.exec(value)
  if (!match) return undefined
  const lowered = match[1].toLowerCase()
  const name = (ALIASES[lowered] ?? lowered) as CommandName
  const kinds = idKindsFor(name)
  if (!kinds) return undefined
  const typed = match[2]
  const prefix = typed.toLowerCase()
  const hits = ids.filter((e) => kinds.includes(e.kind) && e.id.startsWith(prefix))
  if (hits.length !== 1) return undefined
  return { typed, id: hits[0].id }
}

// IDが1つに絞れたとき、打った文字の続き(入力欄に薄く出す)
export function idSuffix(value: string, ids: IdEntry[]): string | undefined {
  const hit = narrowedId(value, ids)
  if (!hit) return undefined
  const suffix = hit.id.slice(hit.typed.length)
  return suffix === '' ? undefined : suffix
}

// Tabが押されたとき、絞れたIDを確定した入力内容(続けて本文や次の操作を打てるよう空白を付ける)
export function idCompletion(value: string, ids: IdEntry[]): string | undefined {
  const suffix = idSuffix(value, ids)
  return suffix === undefined ? undefined : `${value}${suffix} `
}
