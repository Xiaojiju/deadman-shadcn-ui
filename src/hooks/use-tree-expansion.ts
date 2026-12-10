import { useMemo, useState, type SetStateAction } from 'react'

interface TreeNode {
  id: string
  parentId?: string | null
}

export function useTreeExpansion(nodes: TreeNode[], branchesFirst = true) {
  const [override, setOverride] = useState<Set<string>>()
  const defaults = useMemo(() => {
    if (!branchesFirst) return new Set(nodes.slice(0, 8).map((node) => node.id))
    const parents = new Set(nodes.map((node) => node.parentId))
    const roots = nodes.filter((node) => !node.parentId).map((node) => node.id)
    const branches = nodes
      .filter((node) => parents.has(node.id))
      .map((node) => node.id)
    return new Set([...roots, ...branches].slice(0, 8))
  }, [nodes, branchesFirst])

  function setExpanded(next: SetStateAction<Set<string>>) {
    setOverride((current) =>
      typeof next === 'function' ? next(current ?? defaults) : next
    )
  }

  return [override ?? defaults, setExpanded] as const
}
