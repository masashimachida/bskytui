// 入力欄でEscを押したときの動作。打ちかけの文を誤って捨てないよう、段階的に効かせる:
// 打ちかけがあればクリア(メッセージも消す) → 空欄でメッセージがあればメッセージだけ消す → どちらもなければ前の表示へ
export function escapeAction(value: string, hasMessage: boolean): 'clear' | 'dismiss' | 'back' {
  if (value !== '') return 'clear'
  return hasMessage ? 'dismiss' : 'back'
}
