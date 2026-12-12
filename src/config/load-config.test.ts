import { describe, expect, test } from 'vitest'
import { parseConfig } from './load-config.js'
import { DEFAULT_CONFIG } from './defaults.js'

describe('parseConfig', () => {
  test('正常なYAMLで指定した項目のみ上書きされる', () => {
    const yaml = `
display:
  dateFormat: absolute
behavior:
  confirmDelete: false
`
    const { config, warnings } = parseConfig(yaml)
    expect(config.display.dateFormat).toBe('absolute')
    expect(config.behavior.mouseScroll).toBe(DEFAULT_CONFIG.behavior.mouseScroll)
    expect(config.behavior.confirmDelete).toBe(false)
    expect(warnings).toEqual([])
  })

  test('YAML構文エラーなら全体デフォルトにフォールバックし警告を返す', () => {
    const yaml = `keymap:\n  like: [broken`
    const { config, warnings } = parseConfig(yaml)
    expect(config).toEqual(DEFAULT_CONFIG)
    expect(warnings.length).toBe(1)
  })

  test('トップレベルがオブジェクトでなければ全体デフォルトにフォールバックする', () => {
    const { config, warnings } = parseConfig('- just\n- a\n- list')
    expect(config).toEqual(DEFAULT_CONFIG)
    expect(warnings.length).toBe(1)
  })

  test('廃止したkeymapと画像表示の設定は黙って無視する', () => {
    const yaml = 'keymap:\n  like: x\ndisplay:\n  showImages: nope\n  imageMaxWidth: -1\n  imageExpand: sometimes\n'
    const { config, warnings } = parseConfig(yaml)
    expect(config).toEqual(DEFAULT_CONFIG)
    expect(warnings).toEqual([])
  })

  test('display.inlineImagesの既定値はtrue', () => {
    expect(parseConfig('').config.display.inlineImages).toBe(true)
  })

  test('display.inlineImagesがfalseなら反映される', () => {
    const { config, warnings } = parseConfig('display:\n  inlineImages: false\n')
    expect(config.display.inlineImages).toBe(false)
    expect(warnings).toEqual([])
  })

  test('display.inlineImagesがboolean以外なら既定値に戻し警告する', () => {
    const { config, warnings } = parseConfig('display:\n  inlineImages: "no"\n')
    expect(config.display.inlineImages).toBe(true)
    expect(warnings).toEqual(['display.inlineImages: true/falseではないため既定値を使用します'])
  })

  test('behavior.mouseScrollがtrueなら反映される', () => {
    const { config, warnings } = parseConfig('behavior:\n  mouseScroll: true\n')
    expect(config.behavior.mouseScroll).toBe(true)
    expect(warnings).toEqual([])
  })

  test('behavior.mouseScrollの既定値はfalse', () => {
    expect(parseConfig('').config.behavior.mouseScroll).toBe(false)
  })

  test('behavior.mouseScrollがboolean以外ならfalseに戻し警告する', () => {
    const { config, warnings } = parseConfig('behavior:\n  mouseScroll: "yes"\n')
    expect(config.behavior.mouseScroll).toBe(false)
    expect(warnings.length).toBe(1)
  })

  test('display.dateFormatが不正な値ならデフォルトに戻す', () => {
    const yaml = `
display:
  dateFormat: nonsense
`
    const { config, warnings } = parseConfig(yaml)
    expect(config.display.dateFormat).toBe(DEFAULT_CONFIG.display.dateFormat)
    expect(warnings.length).toBe(1)
  })

  test('behavior.confirmDeleteがboolean以外ならデフォルトに戻す', () => {
    const yaml = `
behavior:
  confirmDelete: sometimes
`
    const { config, warnings } = parseConfig(yaml)
    expect(config.behavior.confirmDelete).toBe(DEFAULT_CONFIG.behavior.confirmDelete)
    expect(warnings.length).toBe(1)
  })

  test('空文字列ならデフォルト設定を返す', () => {
    const { config, warnings } = parseConfig('')
    expect(config).toEqual(DEFAULT_CONFIG)
    expect(warnings).toEqual([])
  })
})
