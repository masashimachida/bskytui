import { describe, expect, test } from 'vitest'
import { parseConfig } from './load-config.js'
import { DEFAULT_CONFIG } from './defaults.js'

describe('parseConfig', () => {
  test('正常なYAMLで指定した項目のみ上書きされる', () => {
    const yaml = `
keymap:
  like: L
display:
  showImages: false
behavior:
  confirmDelete: false
`
    const { config, warnings } = parseConfig(yaml)
    expect(config.display.showImages).toBe(false)
    expect(config.display.dateFormat).toBe(DEFAULT_CONFIG.display.dateFormat)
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

  test('keymapセクションは黙って無視し既定値のままにする', () => {
    const { config, warnings } = parseConfig('keymap:\n  like: x\n')
    expect(config.keymap).toEqual(DEFAULT_CONFIG.keymap)
    expect(warnings).toEqual([])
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

  test('display.imageMaxWidthが正の数でなければデフォルトに戻す', () => {
    const yaml = `
display:
  imageMaxWidth: -5
`
    const { config, warnings } = parseConfig(yaml)
    expect(config.display.imageMaxWidth).toBe(DEFAULT_CONFIG.display.imageMaxWidth)
    expect(warnings.length).toBe(1)
  })

  test('display.imageExpandが不正な値ならデフォルトに戻す', () => {
    const yaml = `
display:
  imageExpand: sometimes
`
    const { config, warnings } = parseConfig(yaml)
    expect(config.display.imageExpand).toBe(DEFAULT_CONFIG.display.imageExpand)
    expect(warnings.length).toBe(1)
  })

  test('display.imageExpandがneverやalwaysなら反映される', () => {
    const { config, warnings } = parseConfig('display:\n  imageExpand: always\n')
    expect(config.display.imageExpand).toBe('always')
    expect(warnings).toEqual([])
  })

  test('display.showImagesがboolean以外ならデフォルトに戻す', () => {
    const yaml = `
display:
  showImages: yes-please
`
    const { config, warnings } = parseConfig(yaml)
    expect(config.display.showImages).toBe(DEFAULT_CONFIG.display.showImages)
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
