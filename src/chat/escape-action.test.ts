import { describe, expect, it } from 'vitest'
import { escapeAction } from './escape-action.js'

describe('escapeAction', () => {
  it('何か打ってあればクリア(空白だけでも打ちかけとして扱う)', () => {
    expect(escapeAction('書きかけ', false)).toBe('clear')
    expect(escapeAction(' ', true)).toBe('clear')
  })

  it('入力欄が空でメッセージが出ていれば、メッセージだけ消す', () => {
    expect(escapeAction('', true)).toBe('dismiss')
  })

  it('入力欄が空でメッセージもなければ前の表示に戻る', () => {
    expect(escapeAction('', false)).toBe('back')
  })

  it('一覧(/help・/feed)が出ていれば、入力欄が空のとき一覧を閉じる(メッセージより先)', () => {
    expect(escapeAction('', true, true)).toBe('close-overlay')
    expect(escapeAction('', false, true)).toBe('close-overlay')
  })

  it('一覧が出ていても、打ちかけがあればまずクリア', () => {
    expect(escapeAction('/feed z', false, true)).toBe('clear')
  })
})
