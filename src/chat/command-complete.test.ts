import { describe, expect, it } from 'vitest'
import { commandCandidates, completionHint, completionSuffix, idCompletion, idSuffix, nextCompletion } from './command-complete.js'
import type { IdEntry } from './command-complete.js'

describe('commandCandidates', () => {
  it('/に続けて打った文字で始まるコマンドを、よく使う順に返す', () => {
    expect(commandCandidates('/re')).toEqual(['reply', 'refresh'])
  })

  it('短縮形と同じ1文字なら、その短縮形のコマンドが先頭に来る', () => {
    expect(commandCandidates('/r')[0]).toBe('reply')
    expect(commandCandidates('/p')[0]).toBe('profile')
  })

  it('大文字で打っても候補を出す', () => {
    expect(commandCandidates('/RE')).toEqual(['reply', 'refresh'])
  })

  it('/だけなら全コマンド', () => {
    expect(commandCandidates('/').length).toBeGreaterThan(15)
  })

  it('コマンド名の後に空白や引数があれば候補なし', () => {
    expect(commandCandidates('/reply ')).toEqual([])
    expect(commandCandidates('/reply abc')).toEqual([])
  })

  it('投稿や//で始まる投稿には候補を出さない', () => {
    expect(commandCandidates('hello')).toEqual([])
    expect(commandCandidates('//re')).toEqual([])
  })

  it('一致するコマンドがなければ候補なし', () => {
    expect(commandCandidates('/zzz')).toEqual([])
  })
})

describe('nextCompletion', () => {
  it('Tabで先頭の候補に補完し、引数を打てるよう空白を付ける', () => {
    const r = nextCompletion('/re', null)
    expect(r?.value).toBe('/reply ')
  })

  it('補完した直後にもう一度Tabを押すと次の候補に替わり、最後まで行くと先頭に戻る', () => {
    const first = nextCompletion('/re', null)!
    const second = nextCompletion(first.value, first.state)!
    expect(second.value).toBe('/refresh ')
    const third = nextCompletion(second.value, second.state)!
    expect(third.value).toBe('/reply ')
  })

  it('補完の後に打ち直したら、新しい入力から候補を取り直す', () => {
    const first = nextCompletion('/re', null)!
    expect(nextCompletion('/l', first.state)?.value).toBe('/like ')
  })

  it('候補がなければ何もしない', () => {
    expect(nextCompletion('/zzz', null)).toBeUndefined()
    expect(nextCompletion('hello', null)).toBeUndefined()
  })
})

describe('completionHint', () => {
  it('打っている途中なら候補を並べる', () => {
    expect(completionHint('/re', null)).toBe('Tab:補完  /reply /refresh')
  })

  it('補完で切り替えている間は、今の候補を[]で示す', () => {
    const first = nextCompletion('/re', null)!
    expect(completionHint(first.value, first.state)).toBe('Tab:次の候補  [/reply] /refresh')
  })

  it('候補がなければundefined(通常のヒントを出す)', () => {
    expect(completionHint('hello', null)).toBeUndefined()
    expect(completionHint('/reply abc', null)).toBeUndefined()
  })
})

describe('completionSuffix', () => {
  it('候補が1つに絞れたら、打った文字の続きを返す(入力欄に薄く出す)', () => {
    expect(completionSuffix('/ref', null)).toBe('resh')
    expect(completionSuffix('/no', null)).toBe('tif')
  })

  it('候補が複数ならなし', () => {
    expect(completionSuffix('/re', null)).toBeUndefined()
  })

  it('打ち終えていて続きがなければなし', () => {
    expect(completionSuffix('/reply', null)).toBeUndefined()
  })

  it('Tabで切り替えている間はなし(すでに補完済み)', () => {
    const first = nextCompletion('/ref', null)!
    expect(completionSuffix(first.value, first.state)).toBeUndefined()
  })
})

describe('ID(TypableMap)の補完', () => {
  const ids: IdEntry[] = [
    { id: 'kna', kind: 'post' },
    { id: 'kxt', kind: 'post' },
    { id: 'zmx', kind: 'feed' },
    { id: 'tqe', kind: 'user' },
  ]

  it('IDを打っている途中で1つに絞れたら、続きを薄く出す', () => {
    expect(idSuffix('/like kn', ids)).toBe('a')
    expect(idSuffix('/r k', ids)).toBeUndefined()
    expect(idSuffix('/r kx', ids)).toBe('t')
  })

  it('大文字で打っても絞り込む', () => {
    expect(idSuffix('/like KN', ids)).toBe('a')
  })

  it('コマンドの種類に合うIDだけを候補にする', () => {
    expect(idSuffix('/feed z', ids)).toBe('mx')
    expect(idSuffix('/like z', ids)).toBeUndefined()
    expect(idSuffix('/profile t', ids)).toBe('qe')
  })

  it('IDを取らないコマンドや、本文を打ち始めた後は補完しない', () => {
    expect(idSuffix('/tl kn', ids)).toBeUndefined()
    expect(idSuffix('/reply kna こん', ids)).toBeUndefined()
  })

  it('打ち終えたIDには続きを出さない', () => {
    expect(idSuffix('/like kna', ids)).toBeUndefined()
  })

  it('Tabで、絞れたIDを確定して空白を付ける', () => {
    expect(idCompletion('/reply kn', ids)).toBe('/reply kna ')
    expect(idCompletion('/reply k', ids)).toBeUndefined()
  })
})
