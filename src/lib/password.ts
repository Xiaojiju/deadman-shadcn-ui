export type PasswordStrength = 0 | 1 | 2 | 3 | 4

const LOWER = 'abcdefghijkmnopqrstuvwxyz'
const UPPER = 'ABCDEFGHJKLMNPQRSTUVWXYZ'
const DIGIT = '23456789'
const SYMBOL = '!@#$%^&*'

function pick(source: string) {
  return source[Math.floor(Math.random() * source.length)] ?? source[0]!
}

/** 生成 12 位强密码：含大小写、数字与符号 */
export function generateStrongPassword(length = 12) {
  const pools = [LOWER, UPPER, DIGIT, SYMBOL]
  const required = pools.map(pick)
  const all = pools.join('')
  const rest = Array.from({ length: Math.max(0, length - required.length) }, () =>
    pick(all)
  )
  const chars = [...required, ...rest]
  for (let i = chars.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[chars[i], chars[j]] = [chars[j]!, chars[i]!]
  }
  return chars.join('')
}

export function scorePassword(password: string): PasswordStrength {
  if (!password) return 0
  let score = 0
  if (password.length >= 8) score += 1
  if (password.length >= 12) score += 1
  if (/[a-z]/.test(password) && /[A-Z]/.test(password)) score += 1
  if (/\d/.test(password)) score += 1
  if (/[^A-Za-z0-9]/.test(password)) score += 1
  if (score <= 1) return 1
  if (score === 2) return 2
  if (score === 3) return 3
  return 4
}

export function isPasswordAcceptable(password: string) {
  return (
    password.length >= 8 &&
    password.length <= 128 &&
    /[a-z]/.test(password) &&
    /[A-Z]/.test(password) &&
    /\d/.test(password) &&
    /[^A-Za-z0-9]/.test(password)
  )
}
