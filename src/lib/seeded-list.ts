/**
 * 有真实接口数据时优先使用；默认不再用演示种子回填空列表。
 * 仅当环境变量 VITE_ENABLE_DEMO_SEED=true 时，才在无数据/失败时回退种子（对照设计稿）。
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
  if (import.meta.env.VITE_ENABLE_DEMO_SEED === 'true') {
    return { items: seed, seeded: true }
  }
  return { items: remote ?? [], seeded: false }
}
