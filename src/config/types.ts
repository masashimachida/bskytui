export interface DisplayConfig {
  dateFormat: 'relative' | 'absolute'
  // 流れの中に画像を小さく表示するか(falseなら[画像N枚]の文字だけ)
  inlineImages: boolean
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
