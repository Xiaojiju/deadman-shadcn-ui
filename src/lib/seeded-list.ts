/**
 * 当接口无数据或失败时，回退到本地演示种子数据，便于对照设计稿查看版式。
 * 有真实数据时优先使用接口结果。
 */
export function withSeed<T>(
  remote: T[] | undefined,
  seed: T[],
  options?: { error?: unknown; pending?: boolean }
): { items: T[]; seeded: boolean } {
  if (options?.pending) {
    return { items: remote ?? [], seeded: false }
  }
  if (remote && remote.length > 0) {
    return { items: remote, seeded: false }
  }
  return { items: seed, seeded: true }
}
