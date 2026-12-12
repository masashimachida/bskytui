// 入力欄でEscを押したときの動作。打ちかけの文を誤って捨てないよう、段階的に効かせる:
// 打ちかけがあればクリア → 空欄で一覧(/help・/feed)が出ていれば閉じる → メッセージがあればメッセージだけ消す → 前の表示へ
export function escapeAction(
  value: string,
  hasMessage: boolean,
  hasOverlay = false,
): 'clear' | 'close-overlay' | 'dismiss' | 'back' {
  if (value !== '') return 'clear'
  if (hasOverlay) return 'close-overlay'
  return hasMessage ? 'dismiss' : 'back'
}
