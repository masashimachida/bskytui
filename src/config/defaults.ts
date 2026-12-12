import type { Config } from './types.js'

export const DEFAULT_DISPLAY: Config['display'] = {
  dateFormat: 'relative',
  inlineImages: true,
}

export const DEFAULT_BEHAVIOR: Config['behavior'] = {
  confirmDelete: true,
  mouseScroll: false,
}

export const DEFAULT_CONFIG: Config = {
  display: DEFAULT_DISPLAY,
  behavior: DEFAULT_BEHAVIOR,
}
