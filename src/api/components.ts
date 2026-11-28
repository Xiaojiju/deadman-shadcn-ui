import { useQuery } from '@tanstack/react-query'
import { readSession } from '@/api/auth'
import { request } from '@/api/http'

export interface InstalledComponent {
  code: string
  name: string
  description: string
  apiPrefix: string
  order: number
}

interface SystemAbout {
  name: string
  version: string | null
  developer: string
  description: string
}

export function useInstalledComponents() {
  return useQuery({
    queryKey: ['server', 'components'],
    queryFn: () => request<InstalledComponent[]>('/api/components'),
    enabled: Boolean(readSession()),
    staleTime: 30_000,
  })
}

export function useSystemAbout() {
  return useQuery({
    queryKey: ['server', 'about'],
    queryFn: () => request<SystemAbout>('/api/components/about'),
    enabled: Boolean(readSession()),
  })
}
