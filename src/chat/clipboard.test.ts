import { describe, expect, it } from 'vitest'
import { osc52 } from './clipboard.js'

describe('osc52', () => {
  it('UTF-8をbase64にして包む', () => {
    expect(osc52('あa')).toBe(`\x1b]52;c;${Buffer.from('あa').toString('base64')}\x07`)
  })
})
