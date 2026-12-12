// 入力欄の↑/↓で呼び出すコマンド履歴。起動中だけ保持する。
// 投稿を呼び出してEnterすると二重投稿になるため、/で始まるコマンドだけを積む(//で始まる投稿は除く)。
const MAX_ENTRIES = 100

export function pushHistory(entries: string[], input: string): string[] {
  const text = input.trim()
  if (!text.startsWith('/') || text.startsWith('//')) return entries
  if (entries[entries.length - 1] === text) return entries
  return [...entries, text].slice(-MAX_ENTRIES)
}

// index: 今表示している履歴の位置(nullなら履歴を出していない)。draft: 履歴を出す前に打っていた文
export interface HistoryNav {
  index: number | null
  draft: string
}

export const initialHistoryNav: HistoryNav = { index: null, draft: '' }

// ↑: ひとつ古いコマンドへ。それ以上古いものがなければundefined
export function historyUp(entries: string[], nav: HistoryNav, current: string): { nav: HistoryNav; value: string } | undefined {
  if (entries.length === 0) return undefined
  if (nav.index === null) {
    const index = entries.length - 1
    return { nav: { index, draft: current }, value: entries[index] }
  }
  if (nav.index === 0) return undefined
  const index = nav.index - 1
  return { nav: { ...nav, index }, value: entries[index] }
}

// ↓: ひとつ新しいコマンドへ。一番新しいものの次は打ちかけの文に戻る。履歴を出していなければundefined
export function historyDown(entries: string[], nav: HistoryNav): { nav: HistoryNav; value: string } | undefined {
  if (nav.index === null) return undefined
  if (nav.index < entries.length - 1) {
    const index = nav.index + 1
    return { nav: { ...nav, index }, value: entries[index] }
  }
  return { nav: initialHistoryNav, value: nav.draft }
}
