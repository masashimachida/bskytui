import { initialScrollState, scrollReducer } from './scroll-state.js'
import { viewKey } from './view.js'
import type { ScrollAction, ScrollState } from './scroll-state.js'
import type { ViewId } from './view.js'

// 表示のスタック。各表示のスクロール位置もスタックの要素ごとに持ち、/back で戻ったときに復元する。
export interface NavState {
  stack: { view: ViewId; scroll: ScrollState }[]
}

export type NavAction =
  | { type: 'push'; view: ViewId }
  | { type: 'reset'; view: ViewId }
  | { type: 'back' }
  | { type: 'scroll'; action: ScrollAction }
  // ポーリングで新着が足された。今表示中の表示に対してだけスクロール位置を補正する
  | { type: 'appended-to'; viewKey: string; count: number }

export const initialNavState: NavState = { stack: [{ view: { name: 'timeline' }, scroll: initialScrollState }] }

export function currentView(state: NavState): ViewId {
  return state.stack[state.stack.length - 1].view
}

export function currentScroll(state: NavState): ScrollState {
  return state.stack[state.stack.length - 1].scroll
}

function updateTop(state: NavState, scroll: ScrollState): NavState {
  const top = state.stack[state.stack.length - 1]
  if (top.scroll === scroll) return state
  return { stack: [...state.stack.slice(0, -1), { ...top, scroll }] }
}

export function navReducer(state: NavState, action: NavAction): NavState {
  switch (action.type) {
    case 'push':
      return { stack: [...state.stack, { view: action.view, scroll: initialScrollState }] }
    case 'reset':
      return { stack: [{ view: action.view, scroll: initialScrollState }] }
    case 'back':
      return state.stack.length > 1 ? { stack: state.stack.slice(0, -1) } : state
    case 'scroll':
      return updateTop(state, scrollReducer(currentScroll(state), action.action))
    case 'appended-to':
      if (viewKey(currentView(state)) !== action.viewKey) return state
      return updateTop(state, scrollReducer(currentScroll(state), { type: 'appended', count: action.count }))
  }
}
