import { z } from 'zod'

const sessionKey = 'deadman-shadcn-ui-session'
const sessionSchema = z.object({
  kind: z.literal('backend'),
  accessToken: z.string().min(1),
  expiresAt: z.number().positive(),
})
const tokenResponse = z.object({
  code: z.literal(0),
  data: z.object({
    accessToken: z.string().min(1),
    expiresIn: z
      .union([z.number(), z.string().regex(/^\d+$/)])
      .transform(Number)
      .pipe(z.number().positive()),
  }),
})

export type Session = z.infer<typeof sessionSchema>

export function readStoredSession(): Session | undefined {
  try {
    const result = sessionSchema.safeParse(
      JSON.parse(sessionStorage.getItem(sessionKey) ?? 'null')
    )
    return result.success ? result.data : undefined
  } catch {
    return
  }
}

export function readSession(): Session | undefined {
  const session = readStoredSession()
  if (session && session.expiresAt > Date.now()) return session
}

export async function signIn(username: string, password: string) {
  const response = await fetch('/api/auth/login', {
    method: 'POST',
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username, password }),
    signal: AbortSignal.timeout(12_000),
  })
  if (response.status >= 500) throw new Error('login.serviceUnavailable')
  const payload: unknown = await response.json()
  const parsed = tokenResponse.safeParse(payload)
  if (!response.ok || !parsed.success) return false
  const { accessToken, expiresIn } = parsed.data.data
  const session: Session = {
    kind: 'backend',
    accessToken,
    expiresAt: Date.now() + expiresIn * 1000,
  }
  sessionStorage.setItem(sessionKey, JSON.stringify(session))
  return true
}

export function signOut() {
  sessionStorage.removeItem(sessionKey)
}
