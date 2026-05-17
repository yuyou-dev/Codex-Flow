# Workflow Studio OSS

> 本地可视化 workflow studio：把 Codex CLI 的 `gpt-image-2` 图片生成和 Dreamina Seedance 视频生成编排成可运行的节点链路。

![Workflow Studio OSS 首屏插画，展示浏览器 workflow 画布、Codex CLI 图片节点、Dreamina CLI 视频节点和本地运行产物回写](docs/readme-assets/hero.png)

Workflow Studio OSS 是一个本地优先的工作流工作台。它把命令行里的图片/视频生成能力拆成可视化节点，让你在浏览器里编辑、连接、导入、导出和运行 workflow，同时保留清晰的 schema、API 边界和 CLI 适配层。

它不是通用云端流程平台，而是一个适合研究和改造的最小完整链路：前端画布、最小 HTTP API、Codex 图片节点、Dreamina 视频节点、登录恢复、任务轮询、workflow 文件格式和本地验证脚本都在同一个 monorepo 里。

![Workflow Studio OSS 真实工作台截图，展示左侧节点面板、顶部导入导出工具条和 starter workflow 画布](docs/readme-assets/screenshot-starter-canvas.png)

## 30 秒看懂

| 维度 | 说明 |
| --- | --- |
| 它是什么 | 一个本地浏览器工作台，把文本、图片、视频生成节点接成可运行 workflow。 |
| 它不是什么 | 不是云端托管平台，不包含远程账号托管、部署控制台或多人协作后端。 |
| 图片能力 | `text2image`、`image2image`、`image_upscale` 走本地 Codex CLI，并固定使用 `gpt-image-2`。 |
| 视频能力 | `text2video`、`image2video`、`frames2video`、`multiframe2video`、`multimodal2video` 走本地 Dreamina CLI / Seedance。 |
| 文件格式 | `.workflow.json` 保存作者态 workflow，不保存运行结果、日志、凭据或临时产物。 |
| 适合谁 | 想研究本地生成链路、可视化节点编排、CLI 适配层和 workflow schema 的开发者。 |

## 真实界面导览

真实工作台由三块组成：左侧节点与账户状态、顶部 workflow 操作、中央 React Flow 画布。左侧面板按 Inputs、Processors、Outputs 分组；顶部提供 `Upload Workflow`、`Export`、`Layout`、`Reset Starter`；画布中的节点卡同时承担参数编辑、连接端口、运行按钮和结果预览。

节点卡不是静态图块。它会根据节点类型显示输入/输出 handle、参数控件、素材上传、媒体预览、`Run Node` 和 `Run Chain`。图片和视频预览按真实内容比例展示，避免裁切生成结果。

![Workflow Studio OSS 节点卡截图，展示 Story Video 节点的多输入、参数、输出端口和运行按钮](docs/readme-assets/screenshot-node-card.png)

导入示例 workflow 后，画布会展开更复杂的分支与多输入链路。下面这张截图来自 `resources/workflows/three-image-branching.workflow.json`：三个文本种子先生成三张图片，再进入图片合并、放大和多帧视频链路。

![Workflow Studio OSS 导入示例 workflow 后的画布截图，展示多节点分支、合并节点、视频节点和输出预览节点](docs/readme-assets/screenshot-imported-workflow.png)

## 核心能力

![Workflow Studio OSS 能力看板插画，展示 Codex 图片节点、Dreamina 视频节点、workflow 导入导出、登录恢复和本地 runtime 回写](docs/readme-assets/highlights.png)

- 可视化编排：用浏览器画布连接输入节点、处理节点和输出展示节点。
- 单节点运行：在节点卡上直接运行当前节点，适合调试参数和素材。
- 整链运行：从目标节点向上解析 processor chain，批量执行上游节点。
- 导入导出：用 `workflow.document/v1alpha1` 保存作者态 workflow，便于 diff、迁移和示例复用。
- 登录恢复：视频链路需要 Dreamina 登录时，前端会引导 OAuth Device Flow，并在登录完成后恢复被阻塞的操作。
- 本地 runtime：上传素材、生成产物和运行日志留在本地 `.runtime/`、`.runtime-private/`、`logs/` 边界内。

## 仓库结构

![Workflow Studio OSS 四层结构插画，展示 studio-web、studio-api、dreamina-adapter、workflow-core 的职责边界和调用方向](docs/readme-assets/architecture.png)

仓库按职责分成四层：

- `apps/studio-web`：React 19 + Vite 6 + `@xyflow/react` 画布工作台，包含节点面板、系统状态卡、导入导出、自动布局、运行按钮和结果展示。
- `apps/studio-api`：Express API，默认监听 `127.0.0.1:3100`，处理能力发现、登录、上传、校验、单节点运行、整链运行和任务查询。
- `packages/dreamina-adapter`：CLI 适配层，负责 Codex 图片节点、Dreamina 视频节点、登录会话、命令校验、任务查询和产物收集。
- `packages/workflow-core`：workflow 语义层，负责 schema、starter workflow、导入导出、兼容性检查、多输入顺序和 pending flow。

```text
apps/
  studio-web/        # 浏览器工作台
  studio-api/        # 本地 HTTP API
packages/
  dreamina-adapter/  # Codex / Dreamina CLI 适配
  workflow-core/     # workflow schema、图解析与导入导出
resources/
  workflows/         # 可导入示例 workflow
```

关键接口集中在 API 层：

- `GET /api/capabilities`
- `GET /api/adapter/status`
- `POST /api/adapter/login`
- `GET /api/adapter/login/:sessionId`
- `POST /api/adapter/logout`
- `POST /api/assets/upload`
- `POST /api/nodes/:type/validate`
- `POST /api/nodes/:type/run`
- `POST /api/flows/run`
- `GET /api/tasks/:submitId`

公开静态产物通过 `/runtime/*` 暴露；隔离的 Codex 凭据目录 `/runtime/codex-home` 会显式返回 404。

## 一次请求怎么跑完

![Workflow Studio OSS 运行链路插画，展示画布提交、API 校验、processor chain、Codex/Dreamina CLI 执行、任务轮询和输出节点回写](docs/readme-assets/workflow.png)

运行链路可以拆成两条入口：单节点运行和整链运行。

单节点运行时，前端先调用 `/api/nodes/:type/validate`，再调用 `/api/nodes/:type/run`。API 校验参数和输入后，把请求交给 adapter。Codex 图片节点会同步返回本地图片产物；Dreamina 视频节点可能先返回 `submit_id`，然后由 `/api/tasks/:submitId` 继续轮询。

整链运行时，前端把完整 `nodes + edges + targetNodeId` 提交到 `/api/flows/run`。API 使用 `workflow-core` 解析目标节点的上游 processor chain，逐批执行可运行节点，并把中间产物回写给下游节点。如果链路包含 Dreamina 视频节点且尚未登录，API 返回 `authRequired`，前端引导设备登录，登录成功后恢复刚才的动作。

图片和视频节点的边界是明确的：

- 图片节点返回 `provider: codex-cli`、`runtime: codex-cli`、`model: gpt-image-2`。
- 视频节点走 `dreamina-cli`，提交后可能进入 `querying` 状态。
- Dreamina 图片命令不作为图片节点 fallback 使用。
- Codex CLI 使用隔离的 `.runtime-private/codex-home/<runId>/<nodeId>/`，避免把凭据暴露到公开 runtime。

## Workflow 文件

Workflow 文件统一使用 `.workflow.json` 后缀，schema 为 `workflow.document/v1alpha1`。它保存作者态信息，不保存运行态信息。

会落盘的内容包括：

- `meta`：标题、摘要、标签、难度、创建环境和节点要求。
- `viewport`：画布位置和缩放。
- `groups`：节点分组。
- `nodes`：节点 ID、类型、位置、标签、备注、参数和值。
- `edges`：边 ID、source/target handle，以及多输入顺序 `order`。

不会落盘的内容包括：

- `execution.status`
- `submitId`
- `runId`
- `artifacts`
- `error`
- `cliArgs`
- `health`
- `result`

内置示例位于 `resources/workflows/`：

- `resources/workflows/fanout-image-derivatives.workflow.json`
- `resources/workflows/three-image-branching.workflow.json`
- `resources/workflows/three-image-reference-video.workflow.json`

## 快速开始

![Workflow Studio OSS 快速开始插画，展示 Node.js、Codex CLI、Dreamina CLI、npm install、npm run dev 和本地端口](docs/readme-assets/quick-start.png)

当前项目按本地开发使用来组织。建议准备：

- `Node.js 20+`
- `npm 10+`
- 可用的 `python3`
- 可用并已登录的 `codex` 命令
- 如果要运行视频节点，还需要可用的 `dreamina` 命令

先确认 Codex CLI：

```bash
codex --version
codex login
```

如需运行 Dreamina 视频节点，再安装并检查 Dreamina CLI：

```bash
curl -fsSL https://jimeng.jianying.com/cli | bash
dreamina version
dreamina login -h
dreamina relogin -h
dreamina session -h
dreamina query_result -h
dreamina user_credit
```

安装依赖并启动本地工作台：

```bash
npm install
npm run dev
```

默认地址：

- Web：`http://127.0.0.1:3000`
- API：`http://127.0.0.1:3100`

需要局域网访问时使用：

```bash
npm run dev:lan
```

## 第一次跑通

1. 打开 `http://127.0.0.1:3000`
2. 查看 starter canvas：`Prompt Source -> Primary Generation -> Image Preview`
3. 修改 prompt，或从 `resources/workflows/` 导入示例 workflow
4. 运行图片节点前确认 `codex login` 已完成
5. 运行视频节点前查看左侧账户状态卡
6. 如果视频节点要求登录，按 OAuth Device Flow 提示完成授权
7. 点击节点上的 `Run Node`，或点击链路上的 `Run Chain`
8. 等待输出节点接收生成结果
9. 点击 `Export` 保存 `.workflow.json`，需要恢复时用 `Upload Workflow` 导入

## 验证与开发脚本

常用脚本来自根目录 `package.json`：

```bash
npm run typecheck
npm run test
npm run build
npm run migrate:schema -- --check
```

GitHub runner 安全的完整验证：

```bash
npm run ci:verify
```

包含 Dreamina CLI help audit 的本地验证：

```bash
npm run verify:local
```

`verify:local` 需要 `dreamina` 在 `PATH` 中可用；如果本机使用自定义路径，可以设置 `DREAMINA_BIN` 或 `DREAMINA_CLI`。

## 边界说明

- 这个仓库定位为本地开源源码仓库，不包含远程部署、账号托管或云端服务。
- 图片生成依赖本地 Codex CLI，并固定使用 `gpt-image-2`。
- 视频生成、登录、积分和任务查询依赖本地 Dreamina CLI。
- 默认 `npm run dev` / `npm run start` 只监听本机回环地址；局域网模式需要显式使用 `dev:lan` 或 `start:lan`。
- `.runtime/`、`.runtime-private/`、`logs/` 保存运行产物、隔离凭据和日志，不属于公开源码内容。
- `docs/current-status.md` 和 `docs/project-map.md` 当前不存在；项目事实以现有 README、`docs/technical-overview.md`、`docs/workflow-json-format.md`、源码和 package scripts 为准。

## 进一步阅读

- [技术概览](docs/technical-overview.md)
- [Workflow JSON Format](docs/workflow-json-format.md)
- [贡献指南](CONTRIBUTING.md)

## 许可证

[MIT](LICENSE)
