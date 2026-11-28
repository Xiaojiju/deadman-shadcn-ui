export interface Result<T> {
  code: number
  msg?: string
  data: T
}

/** Java Result: success is determined by business code, not HTTP status alone. */
export function isResultOk(result: Result<unknown> | null | undefined) {
  return result?.code === 0
}
