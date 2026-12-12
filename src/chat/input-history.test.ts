import { describe, expect, it } from 'vitest'
import { historyDown, historyUp, initialHistoryNav, pushHistory } from './input-history.js'

describe('pushHistory', () => {
  it('コマンドだけを末尾に積む(投稿や//で始まる投稿は入れない)', () => {
    let h = pushHistory([], '/like abc')
    h = pushHistory(h, 'こんにちは')
    h = pushHistory(h, '//slash')
    h = pushHistory(h, '/tl')
    expect(h).toEqual(['/like abc', '/tl'])
  })

  it('直前と同じコマンドは重ねない', () => {
    expect(pushHistory(['/tl'], '/tl')).toEqual(['/tl'])
  })

  it('前後の空白は落として積む', () => {
    expect(pushHistory([], '  /notif  ')).toEqual(['/notif'])
  })

  it('100件を超えたら古いものから捨てる', () => {
    const many = Array.from({ length: 100 }, (_, i) => `/t ${i}`)
    const h = pushHistory(many, '/tl')
    expect(h).toHaveLength(100)
    expect(h[0]).toBe('/t 1')
    expect(h[99]).toBe('/tl')
  })
})

describe('historyUp / historyDown', () => {
  const entries = ['/a', '/b', '/c']

  it('↑で新しい順にさかのぼり、最古で止まる', () => {
    let r = historyUp(entries, initialHistoryNav, '')
    expect(r?.value).toBe('/c')
    r = historyUp(entries, r!.nav, r!.value)
    expect(r?.value).toBe('/b')
    r = historyUp(entries, r!.nav, r!.value)
    expect(r?.value).toBe('/a')
    expect(historyUp(entries, r!.nav, r!.value)).toBeUndefined()
  })

  it('↓で戻り、最後は打ちかけの文に戻る', () => {
    let r = historyUp(entries, initialHistoryNav, '書きかけ')
    r = historyUp(entries, r!.nav, r!.value)
    expect(r?.value).toBe('/b')
    r = historyDown(entries, r!.nav)
    expect(r?.value).toBe('/c')
    r = historyDown(entries, r!.nav)
    expect(r?.value).toBe('書きかけ')
    expect(historyDown(entries, r!.nav)).toBeUndefined()
  })

  it('履歴が空なら何もしない', () => {
    expect(historyUp([], initialHistoryNav, '')).toBeUndefined()
  })
})
