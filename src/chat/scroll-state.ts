// 下端基準のスクロール状態。
// offset: 下端から隠れているエントリ数(0 = 最下部を表示中)。
// unseenBelow: 過去を読んでいる間に届いた新着の数(「↓ 新着N件」表示用)。
export interface ScrollState {
  offset: number
  unseenBelow: number
}

export type ScrollAction =
  | { type: 'page-up'; step: number; total: number }
  | { type: 'page-down'; step: number }
  | { type: 'appended'; count: number }
  | { type: 'reset' }

export const initialScrollState: ScrollState = { offset: 0, unseenBelow: 0 }

export function scrollReducer(state: ScrollState, action: ScrollAction): ScrollState {
  switch (action.type) {
    case 'page-up':
      return { ...state, offset: Math.max(0, Math.min(state.offset + action.step, action.total - 1)) }
    case 'page-down': {
      const offset = Math.max(0, state.offset - action.step)
      return { offset, unseenBelow: offset === 0 ? 0 : state.unseenBelow }
    }
    case 'appended':
      // 最下部を見ているときは追従する。過去を読んでいるときは、下に足された分だけ
      // offsetを増やして表示位置を保つ。
      if (state.offset === 0) return state
      return { offset: state.offset + action.count, unseenBelow: state.unseenBelow + action.count }
    case 'reset':
      return initialScrollState
  }
}

// 過去の自動読み込みを発火させるかの判定
export function isAtTop(state: ScrollState, total: number, visibleCount: number): boolean {
  return state.offset + visibleCount >= total
}

// PageUp/PageDownで動かす件数。1画面ぶん動かすと読んでいた位置を見失いやすいので半分にする
export function pageStep(visibleCount: number): number {
  return Math.max(1, Math.floor(visibleCount / 2))
}
