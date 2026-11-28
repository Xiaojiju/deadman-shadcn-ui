# deadman-shadcn-ui

管理控制台前端（Vite + React + TypeScript + shadcn UI + Tailwind），按 Stitch 项目「Admin Base Design System」可见画布与 PRD V1.1 实现。

## 界面预览

登录页：

![登录页](docs/screenshots/01-login.png)

系统概览：

![系统概览](docs/screenshots/02-overview.png)

用户管理：

![用户管理](docs/screenshots/03-users.png)

角色与权限：

![角色与权限](docs/screenshots/04-roles.png)

部门管理：

![部门管理](docs/screenshots/05-departments.png)

站内信通知：

![站内信通知](docs/screenshots/06-inbox.png)

## 启动

在本目录执行：

```bash
pnpm install
pnpm dev
```

开发服务固定在 [http://127.0.0.1:5178/](http://127.0.0.1:5178/)（`strictPort`，不会改用其他端口）。路由为 Hash 模式，登录页预览地址为 [http://127.0.0.1:5178/#/login](http://127.0.0.1:5178/#/login)。

Vite 将 `/api`、`/files` 代理到 `http://localhost:8080`，将 `/ws` 代理到 `ws://localhost:8080`。请确保后端已在 8080 端口运行；本项目不会启动或重启 8080。

其它常用命令：

```bash
pnpm test
pnpm lint
pnpm format:check
pnpm build
```

## 说明

- 外观设置包含显示模式、预设主题色、自定义品牌色和语言（本地键 `THEME_CONFIG_V1`）。
- 流程中心、企业知识库、全局 Agent 与文件管理中心按可见画布提供完整界面；在后端接口就绪前，写入类操作不可用。
- 不要对其他 templates 项目或后端做改动。
