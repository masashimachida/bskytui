import { describe, expect, it, vi } from 'vitest'
import { MouseSelection } from './mouse-selection.js'
import type { SelectionScreen } from './mouse-selection.js'
import type { MouseEvent } from './mouse.js'
import type { Span } from './selection.js'

function screen(lines: string[], cols = 40): SelectionScreen & { lines: string[] } {
  const s = {
    lines,
    rows: lines.length,
    cols,
    cell: (r: number, c: number) => {
      const ch = s.lines[r]?.[c]
      return ch === undefined ? { chars: '', width: 1 } : { chars: ch, width: 1 }
    },
    paint: (spans: Span[], highlight: boolean) => spans.map((sp) => `${highlight ? '+' : '-'}${sp.row}:${sp.from}-${sp.to}`).join(' '),
    whenIdle: () => Promise.resolve(),
  }
  return s
}

function setup(lines: string[]) {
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
  }
  const sel = new MouseSelection(scr, deps)
  const ev = (type: MouseEvent['type'], row: number, col: number, button = 0) => sel.handle({ type, button, row, col })
  return { scr, sel, deps, ev, advance: (ms: number) => (time += ms), runTimers: () => timers.splice(0).forEach((f) => f()) }
}

const flush = () => new Promise((r) => setImmediate(r))

describe('MouseSelection', () => {
  it('ドラッグすると反転表示し、離すとその文字をコピーする', async () => {
    const { sel, deps, ev } = setup(['hello world', 'second line'])
    ev('press', 0, 6)
    ev('drag', 1, 5)
    expect(deps.write).toHaveBeenLastCalledWith('+0:6-39 +1:0-5')
    ev('release', 1, 5)
    await flush()
    expect(deps.copy).toHaveBeenCalledWith('world\nsecond')
    expect(deps.onCopied).toHaveBeenCalledWith('world\nsecond')
    expect(sel.hasSelection).toBe(true)
  })

  it('ドラッグを広げ直すときは、前の範囲を戻してから新しい範囲を描く', () => {
    const { deps, ev } = setup(['hello world'])
    ev('press', 0, 0)
    ev('drag', 0, 4)
    ev('drag', 0, 2)
    expect(deps.write).toHaveBeenLastCalledWith('-0:0-4+0:0-2')
  })

  it('次に押すと前の選択を消す', () => {
    const { deps, ev } = setup(['hello world'])
    ev('press', 0, 0)
    ev('drag', 0, 4)
    ev('release', 0, 4)
    ev('press', 0, 8)
    expect(deps.write).toHaveBeenLastCalledWith('-0:0-4')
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

  it('URLを1回クリックすると少し待ってから開く。ダブルクリックなら開かない', () => {
    const { deps, ev, advance, runTimers } = setup(['see https://x.com/a now'])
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

  it('画面の文字から引けるリンク先(本文の縮められたリンク)があれば、それを開く', () => {
    const { sel, deps, runTimers } = setup(['see x.com/ab... now'])
    const linked = new MouseSelection((sel as unknown as { screen: SelectionScreen }).screen, {
      ...deps,
      linkAt: (_g, pos) => (pos.col >= 4 && pos.col <= 13 ? 'https://x.com/abcdef' : undefined),
    })
    linked.handle({ type: 'press', button: 0, row: 0, col: 6 })
    linked.handle({ type: 'release', button: 0, row: 0, col: 6 })
    runTimers()
    expect(deps.openUrl).toHaveBeenCalledWith('https://x.com/abcdef')
  })

  it('URL以外のクリックは何もしない', () => {
    const { deps, ev, runTimers } = setup(['plain text'])
    ev('press', 0, 2)
    ev('release', 0, 2)
    runTimers()
    expect(deps.openUrl).not.toHaveBeenCalled()
    expect(deps.copy).not.toHaveBeenCalled()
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
    expect(deps.write).toHaveBeenCalledWith('+0:0-4')

    deps.write.mockClear()
    scr.lines[0] = 'other text'
    sel.screenWritten()
    await flush()
    await flush()
    expect(deps.write).not.toHaveBeenCalled()
    expect(sel.hasSelection).toBe(false)
  })

  it('選択を戻したときとドラッグを離したときに、画面の画像を描き直すよう知らせる(ドラッグ中は知らせない)', () => {
    const onRestored = vi.fn()
    const { scr, deps } = setup(['hello world'])
    const sel = new MouseSelection(scr, { ...deps, onRestored })
    sel.handle({ type: 'press', button: 0, row: 0, col: 0 })
    sel.handle({ type: 'drag', button: 0, row: 0, col: 4 })
    sel.handle({ type: 'drag', button: 0, row: 0, col: 2 })
    expect(onRestored).not.toHaveBeenCalled()
    sel.handle({ type: 'release', button: 0, row: 0, col: 2 })
    expect(onRestored).toHaveBeenCalledTimes(1)
    sel.clear()
    expect(onRestored).toHaveBeenCalledTimes(2)
  })

  it('clearで選択を戻して外す', () => {
    const { deps, ev, sel } = setup(['hello world'])
    ev('press', 0, 0)
    ev('drag', 0, 4)
    sel.clear()
    expect(deps.write).toHaveBeenLastCalledWith('-0:0-4')
    expect(sel.hasSelection).toBe(false)
  })
})
