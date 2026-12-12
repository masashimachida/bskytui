export interface DisplayConfig {
  dateFormat: 'relative' | 'absolute'
}

export interface BehaviorConfig {
  confirmDelete: boolean
  // マウスホイールでのスクロール。有効にすると端末の通常のドラッグ選択が使えなくなるため既定はfalse
  mouseScroll: boolean
}

export interface Config {
  display: DisplayConfig
  behavior: BehaviorConfig
}
