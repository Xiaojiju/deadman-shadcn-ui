import type { Department } from '@/types/system'

export type DeptTreeNode = Department & { children: DeptTreeNode[] }

/** 构建部门树（按 sortOrder / 名称）。 */
export function buildDepartmentTree(items: Department[]): DeptTreeNode[] {
  const sorted = items
    .slice()
    .sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name))
  const ids = new Set(sorted.map((item) => item.id))
  const byParent = new Map<string, Department[]>()
  for (const item of sorted) {
    const key = item.parentId && ids.has(item.parentId) ? item.parentId : ''
    const list = byParent.get(key) ?? []
    list.push(item)
    byParent.set(key, list)
  }
  const walk = (parentKey: string): DeptTreeNode[] =>
    (byParent.get(parentKey) ?? []).map((item) => ({
      ...item,
      children: walk(item.id),
    }))
  return walk('')
}

/** 收集某部门及其全部下级 ID。 */
export function collectDepartmentDescendantIds(
  rootId: string,
  items: Department[]
): Set<string> {
  const children = new Map<string, string[]>()
  for (const item of items) {
    if (!item.parentId) continue
    const list = children.get(item.parentId) ?? []
    list.push(item.id)
    children.set(item.parentId, list)
  }
  const ids = new Set<string>([rootId])
  const stack = [...(children.get(rootId) ?? [])]
  while (stack.length) {
    const id = stack.pop()!
    if (ids.has(id)) continue
    ids.add(id)
    for (const child of children.get(id) ?? []) stack.push(child)
  }
  return ids
}
