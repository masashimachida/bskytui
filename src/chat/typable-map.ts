import type { Author, FeedInfo, PostSummary } from '../api/types.js'

// TwitterIrcGateway(TIG)のTypableMapにならい、流れに出す投稿・ユーザー・フィードへ
// 打ちやすい短いIDを割り当てる。コマンドはこのIDで対象を指定する。
export type IdTarget =
  | { kind: 'post'; post: PostSummary }
  | { kind: 'user'; author: Author }
  | { kind: 'feed'; feed: FeedInfo }

export interface TypableMap {
  // 同一の対象(post.uri / author.did / feed.uri)には同一IDを返し、保存する値は最新で上書きする
  idFor(target: IdTarget): string
  // 大文字小文字を区別しない
  resolve(id: string): IdTarget | undefined
  // 割り当て済みのIDと対象の種類(入力欄での補完用)
  entries(): { id: string; kind: IdTarget['kind'] }[]
}

// i, l, o は 1 / 0 と見間違えやすいので除く
export const TYPABLE_ID_ALPHABET = 'abcdefghjkmnpqrstuvwxyz'
const BASE_LENGTH = 3
const MAX_ATTEMPTS_PER_LENGTH = 50

function targetKey(target: IdTarget): string {
  switch (target.kind) {
    case 'post':
      return `post:${target.post.uri}`
    case 'user':
      return `user:${target.author.did}`
    case 'feed':
      return `feed:${target.feed.uri}`
  }
}

export function createTypableMap(random: () => number = Math.random): TypableMap {
  const idByKey = new Map<string, string>()
  const targetById = new Map<string, IdTarget>()

  function randomId(length: number): string {
    let id = ''
    for (let i = 0; i < length; i++) {
      id += TYPABLE_ID_ALPHABET[Math.floor(random() * TYPABLE_ID_ALPHABET.length) % TYPABLE_ID_ALPHABET.length]
    }
    return id
  }

  function allocate(): string {
    for (let length = BASE_LENGTH; ; length++) {
      for (let attempt = 0; attempt < MAX_ATTEMPTS_PER_LENGTH; attempt++) {
        const id = randomId(length)
        if (!targetById.has(id)) return id
      }
      // 乱数が偏っていても必ず終わるよう、試行が尽きたら順に空きを探す
      if (length > BASE_LENGTH) {
        for (let n = 0; ; n++) {
          let id = ''
          let rest = n
          for (let i = 0; i < length; i++) {
            id = TYPABLE_ID_ALPHABET[rest % TYPABLE_ID_ALPHABET.length] + id
            rest = Math.floor(rest / TYPABLE_ID_ALPHABET.length)
          }
          if (rest > 0) break
          if (!targetById.has(id)) return id
        }
      }
    }
  }

  return {
    idFor(target) {
      const key = targetKey(target)
      let id = idByKey.get(key)
      if (!id) {
        id = allocate()
        idByKey.set(key, id)
      }
      targetById.set(id, target)
      return id
    },
    resolve(id) {
      return targetById.get(id.toLowerCase())
    },
    entries() {
      return [...targetById].map(([id, target]) => ({ id, kind: target.kind }))
    },
  }
}
