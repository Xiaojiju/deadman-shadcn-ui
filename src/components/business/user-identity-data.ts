import type { User } from '@/types/system'

export type UserIdentityData = {
  name?: string | null
  username?: string | null
  code?: string | null
  avatarUrl?: string | null
  department?: string | null
  position?: string | null
}

export function userDisplayName(user: UserIdentityData) {
  return (user.name || user.username || user.code || '—').trim() || '—'
}

export function userInitials(user: UserIdentityData, length = 1) {
  const text = userDisplayName(user)
  if (text === '—') return '?'
  return text.slice(0, Math.max(1, length))
}

export function toUserIdentity(user: User): UserIdentityData {
  return {
    name: user.name,
    username: user.username,
    code: user.code,
    avatarUrl: user.avatarUrl,
    department: user.department,
    position: user.jobTitle,
  }
}

export function initials(name?: string) {
  const text = (name ?? '').trim()
  if (!text) return ''
  return text.slice(0, 2)
}
