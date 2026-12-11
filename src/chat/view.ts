export type ViewId =
  | { name: 'timeline' }
  | { name: 'notifications' }
  | { name: 'feed'; uri: string; displayName: string }
  | { name: 'thread'; uri: string }
  | { name: 'profile'; actor: string }

export function viewLabel(view: ViewId): string {
  switch (view.name) {
    case 'timeline':
      return 'タイムライン'
    case 'notifications':
      return '通知'
    case 'feed':
      return view.displayName
    case 'thread':
      return 'スレッド'
    case 'profile':
      return 'プロフィール'
  }
}

export function viewKey(view: ViewId): string {
  switch (view.name) {
    case 'feed':
      return `feed:${view.uri}`
    case 'thread':
      return `thread:${view.uri}`
    case 'profile':
      return `profile:${view.actor}`
    default:
      return view.name
  }
}
