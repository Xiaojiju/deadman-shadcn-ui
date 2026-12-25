export interface NavItem {
  to: string
  labelKey: string
  glyph: string
  permissionRoute?: string
  badge?: 'inbox'
}

export interface NavGroup {
  id: string
  labelKey: string
  items: NavItem[]
}

export const navGroups: NavGroup[] = [
  {
    id: 'workbench',
    labelKey: 'nav.workbench',
    items: [{ to: '/overview', labelKey: 'nav.overview', glyph: 'dashboard' }],
  },
  {
    id: 'process',
    labelKey: 'nav.process',
    items: [
      {
        to: '/process/start',
        labelKey: 'nav.processStart',
        glyph: 'playlist_add',
        permissionRoute: '/process/start',
      },
      {
        to: '/process/tasks',
        labelKey: 'nav.processTasks',
        glyph: 'pending_actions',
        permissionRoute: '/process/tasks',
      },
      {
        to: '/process/archived',
        labelKey: 'nav.processArchived',
        glyph: 'task_alt',
        permissionRoute: '/process/archived',
      },
      {
        to: '/process/models',
        labelKey: 'nav.processModels',
        glyph: 'hub',
        permissionRoute: '/process/models',
      },
    ],
  },
  {
    id: 'system',
    labelKey: 'nav.system',
    items: [
      {
        to: '/system/users',
        labelKey: 'nav.users',
        glyph: 'group',
        permissionRoute: '/system/users',
      },
      {
        to: '/system/departments',
        labelKey: 'nav.departments',
        glyph: 'account_tree',
        permissionRoute: '/system/departments',
      },
      {
        to: '/system/positions',
        labelKey: 'nav.positions',
        glyph: 'badge',
        permissionRoute: '/system/positions',
      },
      {
        to: '/system/roles',
        labelKey: 'nav.roles',
        glyph: 'security',
        permissionRoute: '/system/roles',
      },
      {
        to: '/system/permissions',
        labelKey: 'nav.permissions',
        glyph: 'policy',
        permissionRoute: '/system/permissions',
      },
      {
        to: '/system/dictionaries',
        labelKey: 'nav.dictionaries',
        glyph: 'menu_book',
        permissionRoute: '/system/dictionaries',
      },
    ],
  },
  {
    id: 'files',
    labelKey: 'nav.files',
    items: [
      {
        to: '/files',
        labelKey: 'nav.fileManager',
        glyph: 'folder',
        permissionRoute: '/files',
      },
    ],
  },
  {
    id: 'knowledge',
    labelKey: 'nav.knowledge',
    items: [
      {
        to: '/knowledge',
        labelKey: 'nav.knowledgeHome',
        glyph: 'auto_stories',
      },
    ],
  },
  {
    id: 'messages',
    labelKey: 'nav.messages',
    items: [
      {
        to: '/messages/inbox',
        labelKey: 'nav.inbox',
        glyph: 'notifications',
        permissionRoute: '/messages/inbox',
        badge: 'inbox',
      },
    ],
  },
]

export const settingsNav: NavItem[] = [
  {
    to: '/settings/account',
    labelKey: 'settings.navAccount',
    glyph: 'person',
    permissionRoute: '/settings/account',
  },
  {
    to: '/settings/password',
    labelKey: 'settings.navPassword',
    glyph: 'lock',
    permissionRoute: '/settings/password',
  },
  {
    to: '/settings/appearance',
    labelKey: 'settings.navAppearance',
    glyph: 'palette',
  },
  {
    to: '/settings/notifications',
    labelKey: 'settings.navNotifications',
    glyph: 'notifications',
  },
]

export const settingsEntry: NavItem = {
  to: '/settings/account',
  labelKey: 'nav.settings',
  glyph: 'settings',
}

export const storageKeys: Record<string, string> = {
  '/settings/account': 'ACCOUNT_PROFILE_V1',
  '/settings/password': 'HASH_SHA256_V1',
  '/settings/appearance': 'THEME_CONFIG_V1',
  '/settings/notifications': 'NOTIFY_CONFIG_V1',
}

export function crumbsFor(
  pathname: string
): { labelKey: string; to?: string }[] {
  const map: Record<string, { labelKey: string; to?: string }[]> = {
    '/overview': [
      { labelKey: 'nav.workbench', to: '/overview' },
      { labelKey: 'nav.overview' },
    ],
    '/settings/account': [
      { labelKey: 'nav.workbench', to: '/overview' },
      { labelKey: 'nav.settings', to: '/settings/account' },
      { labelKey: 'settings.navAccount' },
    ],
    '/settings/password': [
      { labelKey: 'nav.workbench', to: '/overview' },
      { labelKey: 'nav.settings', to: '/settings/account' },
      { labelKey: 'settings.navPassword' },
    ],
    '/settings/appearance': [
      { labelKey: 'nav.workbench', to: '/overview' },
      { labelKey: 'nav.settings', to: '/settings/account' },
      { labelKey: 'settings.navAppearance' },
    ],
    '/settings/notifications': [
      { labelKey: 'nav.workbench', to: '/overview' },
      { labelKey: 'nav.settings', to: '/settings/account' },
      { labelKey: 'settings.navNotifications' },
    ],
  }
  if (map[pathname]) return map[pathname]
  if (pathname.startsWith('/system/')) {
    const leaf = pathname.replace('/system/', '')
    const key =
      leaf === 'users'
        ? 'nav.users'
        : leaf === 'departments'
          ? 'nav.departments'
          : leaf === 'positions'
            ? 'nav.positions'
            : leaf === 'roles'
              ? 'nav.roles'
              : leaf === 'permissions'
                ? 'nav.permissions'
                : leaf === 'dictionaries'
                  ? 'nav.dictionaries'
                  : leaf === 'audit'
                    ? 'nav.audit'
                    : 'nav.system'
    return [
      { labelKey: 'nav.workbench', to: '/overview' },
      { labelKey: 'nav.system' },
      { labelKey: key },
    ]
  }
  if (pathname.startsWith('/process/')) {
    if (pathname.startsWith('/process/start/drafts')) {
      return [
        { labelKey: 'nav.workbench', to: '/overview' },
        { labelKey: 'nav.process' },
        { labelKey: 'nav.processStart', to: '/process/start' },
        { labelKey: 'process.draftsTitle' },
      ]
    }
    if (pathname.startsWith('/process/models/workbench')) {
      return [
        { labelKey: 'nav.workbench', to: '/overview' },
        { labelKey: 'nav.process' },
        { labelKey: 'nav.processModels', to: '/process/models' },
        { labelKey: 'nav.processWorkbench' },
      ]
    }
    if (pathname.startsWith('/process/models/form')) {
      return [
        { labelKey: 'nav.workbench', to: '/overview' },
        { labelKey: 'nav.process' },
        { labelKey: 'nav.processModels', to: '/process/models' },
        { labelKey: 'nav.processForm' },
      ]
    }
    const key = pathname.includes('models')
      ? 'nav.processModels'
      : pathname.includes('archived')
        ? 'nav.processArchived'
        : pathname.includes('start')
          ? 'nav.processStart'
          : 'nav.processTasks'
    return [
      { labelKey: 'nav.workbench', to: '/overview' },
      { labelKey: 'nav.process' },
      { labelKey: key },
    ]
  }
  if (pathname.startsWith('/knowledge')) {
    return [
      { labelKey: 'nav.workbench', to: '/overview' },
      { labelKey: 'nav.knowledge' },
      { labelKey: 'nav.knowledgeHome' },
    ]
  }
  if (pathname.startsWith('/files')) {
    return [
      { labelKey: 'nav.workbench', to: '/overview' },
      { labelKey: 'nav.files' },
      { labelKey: 'nav.fileManager' },
    ]
  }
  if (pathname.startsWith('/messages')) {
    const key = pathname.includes('compose')
      ? 'messages.composeTitle'
      : pathname.includes('sent')
        ? 'messages.sent'
        : 'nav.inbox'
    return [
      { labelKey: 'nav.workbench', to: '/overview' },
      { labelKey: 'nav.messages' },
      { labelKey: key },
    ]
  }
  return [{ labelKey: 'nav.workbench', to: '/overview' }]
}
