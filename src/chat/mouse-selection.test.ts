import { describe, expect, it, vi } from 'vitest'
import { MouseSelection } from './mouse-selection.js'
import type { SelectionDeps, SelectionScreen } from './mouse-selection.js'
import type { MouseEvent } from './mouse.js'
import type { CellStyle } from './screen-mirror.js'
import type { Span } from './selection.js'

// 描かれたマスの見た目を覚えておく偽の画面。marks(row)で「#=反転 _=下線 *=両方 .=なし」の列にして確かめる
function screen(lines: string[], cols = 40) {
  const styles = new Map<string, CellStyle>()
  const s = {
    lines,
    rows: lines.length,
    cols,
    cell: (r: number, c: number) => {
      const ch = s.lines[r]?.[c]
      return ch === undefined ? { chars: '', width: 1 } : { chars: ch, width: 1 }
    },
    paint: (spans: Span[], style: (row: number, col: number) => CellStyle) => {
      for (const sp of spans) for (let c = sp.from; c <= sp.to; c++) styles.set(`${sp.row},${c}`, style(sp.row, c))
      return spans.length > 0 ? 'painted' : ''
    },
    whenIdle: () => Promise.resolve(),
    marks: (row: number) =>
      Array.from({ length: s.lines[row].length }, (_, c) => {
        const st = styles.get(`${row},${c}`) ?? {}
        return st.inverse && st.underline ? '*' : st.inverse ? '#' : st.underline ? '_' : '.'
      }).join(''),
  }
  return s satisfies SelectionScreen
}

// 期待する見た目を [記号, 個数] の並びで書く
const m = (...parts: [string, number][]) => parts.map(([ch, n]) => ch.repeat(n)).join('')

function setup(lines: string[], extra: Partial<SelectionDeps> = {}) {
  const scr = screen(lines)
  let time = 0
  const timers: (() => void)[] = []
  const deps = {
    write: vi.fn(),
    copy: vi.fn(() => Promise.resolve()),
    openUrl: vi.fn(),
    onCopied: vi.fn(),
    onCopyFailed: vi.fn(),
    now: () => time,
    setTimer: (fn: () => void) => timers.push(fn),
    clearTimer: (t: unknown) => {
      timers[(t as number) - 1] = () => {}
    },
    ...extra,
  }
  const sel = new MouseSelection(scr, deps)
  const ev = (type: MouseEvent['type'], row: number, col: number, button = 0) => sel.handle({ type, button, row, col })
  return { scr, sel, deps, ev, advance: (ms: number) => (time += ms), runTimers: () => timers.splice(0).forEach((f) => f()) }
}

const flush = () => new Promise((r) => setImmediate(r))

// 'see https://x.com/a now' のURLは4〜18列(15文字)
const URL_LINE = 'see https://x.com/a now'

describe('MouseSelection の選択とコピー', () => {
  it('ドラッグすると反転表示し、離すとその文字をコピーする', async () => {
    const { scr, sel, deps, ev } = setup(['hello world', 'second line'])
    ev('press', 0, 6)
    ev('drag', 1, 5)
    expect(scr.marks(0)).toBe(m(['.', 6], ['#', 5]))
    expect(scr.marks(1)).toBe(m(['#', 6], ['.', 5]))
    ev('release', 1, 5)
    await flush()
    expect(deps.copy).toHaveBeenCalledWith('world\nsecond')
    expect(deps.onCopied).toHaveBeenCalledWith('world\nsecond')
    expect(sel.hasSelection).toBe(true)
  })

  it('ドラッグを縮めると、外れたところは元に戻る', () => {
    const { scr, ev } = setup(['hello world'])
    ev('press', 0, 0)
    ev('drag', 0, 4)
    ev('drag', 0, 2)
    expect(scr.marks(0)).toBe(m(['#', 3], ['.', 8]))
  })

  it('次に押すと前の選択を消す', () => {
    const { scr, ev } = setup(['hello world'])
    ev('press', 0, 0)
    ev('drag', 0, 4)
    ev('release', 0, 4)
    ev('press', 0, 8)
    expect(scr.marks(0)).toBe(m(['.', 11]))
  })

  it('ダブルクリックで単語、トリプルクリックで行を選んでコピーする', () => {
    const { deps, ev, advance } = setup(['  see https://x.com/a now  '])
    ev('press', 0, 10)
    ev('release', 0, 10)
    advance(100)
    ev('press', 0, 10)
    expect(deps.copy).toHaveBeenLastCalledWith('https://x.com/a')
    ev('release', 0, 10)
    advance(100)
    ev('press', 0, 10)
    expect(deps.copy).toHaveBeenLastCalledWith('see https://x.com/a now')
  })

  it('左ボタン以外は無視する', () => {
    const { deps, ev } = setup(['hello'])
    ev('press', 0, 0, 2)
    ev('drag', 0, 3, 2)
    expect(deps.write).not.toHaveBeenCalled()
  })

  it('空白だけを選んだらコピーせず選択も外す', () => {
    const { deps, ev, sel } = setup(['a     b'])
    ev('press', 0, 2)
    ev('drag', 0, 4)
    ev('release', 0, 4)
    expect(deps.copy).not.toHaveBeenCalled()
    expect(sel.hasSelection).toBe(false)
  })

  it('画面が描き直されたら反転表示を置き直す。中身が変わっていたら選択を外す', async () => {
    const { scr, sel, deps, ev } = setup(['hello world'])
    ev('press', 0, 0)
    ev('drag', 0, 4)
    ev('release', 0, 4)
    deps.write.mockClear()
    sel.screenWritten()
    await flush()
    await flush()
    expect(deps.write).toHaveBeenCalled()
    expect(scr.marks(0)).toBe(m(['#', 5], ['.', 6]))

    deps.write.mockClear()
    scr.lines[0] = 'other text.'
    sel.screenWritten()
    await flush()
    await flush()
    expect(deps.write).not.toHaveBeenCalled()
    expect(sel.hasSelection).toBe(false)
  })

  it('clearで選択を戻して外す', () => {
    const { scr, ev, sel } = setup(['hello world'])
    ev('press', 0, 0)
    ev('drag', 0, 4)
    sel.clear()
    expect(scr.marks(0)).toBe(m(['.', 11]))
    expect(sel.hasSelection).toBe(false)
  })

  it('選択を戻したときとドラッグを離したときに、画面の画像を描き直すよう知らせる(ドラッグ中は知らせない)', () => {
    const onRestored = vi.fn()
    const { sel, ev } = setup(['hello world'], { onRestored })
    ev('press', 0, 0)
    ev('drag', 0, 4)
    ev('drag', 0, 2)
    expect(onRestored).not.toHaveBeenCalled()
    ev('release', 0, 2)
    expect(onRestored).toHaveBeenCalledTimes(1)
    sel.clear()
    expect(onRestored).toHaveBeenCalledTimes(2)
  })
})

describe('MouseSelection のリンク', () => {
  it('URLを1回クリックすると少し待ってから開く。ダブルクリックなら開かない', () => {
    const { deps, ev, advance, runTimers } = setup([URL_LINE])
    ev('press', 0, 8)
    ev('release', 0, 8)
    runTimers()
    expect(deps.openUrl).toHaveBeenCalledWith('https://x.com/a')

    deps.openUrl.mockClear()
    advance(1000)
    ev('press', 0, 8)
    ev('release', 0, 8)
    advance(100)
    ev('press', 0, 8)
    runTimers()
    expect(deps.openUrl).not.toHaveBeenCalled()
  })

  it('URL以外のクリックは何もしない', () => {
    const { deps, ev, runTimers } = setup(['plain text'])
    ev('press', 0, 2)
    ev('release', 0, 2)
    runTimers()
    expect(deps.openUrl).not.toHaveBeenCalled()
    expect(deps.copy).not.toHaveBeenCalled()
  })

  it('画面の文字から引けるリンク先(本文の縮められたリンク)があれば、それを開く', () => {
    const linkRangeAt = (_g: unknown, pos: { col: number }) =>
      pos.col >= 4 && pos.col <= 14 ? { url: 'https://x.com/abcdef', spans: [{ row: 0, from: 4, to: 14 }] } : undefined
    const { deps, ev, runTimers } = setup(['see x.com/ab... now'], { linkRangeAt })
    ev('press', 0, 6)
    ev('release', 0, 6)
    runTimers()
    expect(deps.openUrl).toHaveBeenCalledWith('https://x.com/abcdef')
  })

  it('マウスがリンクの上に来たら下線を引き、外れたら戻す。同じリンクの中で動いても描き直さない', () => {
    const { scr, deps, ev } = setup([URL_LINE])
    ev('move', 0, 1, 3)
    expect(deps.write).not.toHaveBeenCalled()
    ev('move', 0, 8, 3)
    expect(scr.marks(0)).toBe(m(['.', 4], ['_', 15], ['.', 4]))
    deps.write.mockClear()
    ev('move', 0, 10, 3)
    expect(deps.write).not.toHaveBeenCalled()
    ev('move', 0, 21, 3)
    expect(scr.marks(0)).toBe(m(['.', 23]))
  })

  it('縮められたリンクも、その範囲に下線を引く', () => {
    const linkRangeAt = (_g: unknown, pos: { col: number }) =>
      pos.col >= 4 && pos.col <= 14 ? { url: 'https://x.com/abcdef', spans: [{ row: 0, from: 4, to: 14 }] } : undefined
    const { scr, ev } = setup(['see x.com/ab... now'], { linkRangeAt })
    ev('move', 0, 6, 3)
    expect(scr.marks(0)).toBe(m(['.', 4], ['_', 11], ['.', 4]))
  })

  it('ドラッグ中は下線を消し、離したら付け直す(選択と重なるところは両方)', () => {
    const { scr, ev } = setup([URL_LINE])
    ev('move', 0, 8, 3)
    ev('press', 0, 0)
    ev('drag', 0, 9)
    expect(scr.marks(0)).toBe(m(['#', 10], ['.', 13]))
    ev('release', 0, 9)
    expect(scr.marks(0)).toBe(m(['#', 4], ['*', 6], ['_', 9], ['.', 4]))
  })

  it('画面が描き直されたら、マウスの下のものに合わせて下線を引き直す', async () => {
    const { scr, sel, ev } = setup(['plain text here........'])
    ev('move', 0, 8, 3)
    expect(scr.marks(0)).toBe(m(['.', 23]))
    scr.lines[0] = URL_LINE
    sel.screenWritten()
    await flush()
    await flush()
    expect(scr.marks(0)).toBe(m(['.', 4], ['_', 15], ['.', 4]))
  })
})
