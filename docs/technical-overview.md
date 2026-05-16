# 技术概览

## 运行链路

1. `studio-web` 读取 `/api/capabilities` 得到节点定义，并读取 `/api/adapter/status` 形成系统状态展示
2. 用户在画布上编辑 workflow，并把输入素材上传到 `/api/assets/upload`
3. 单节点运行时，前端先调用 `/api/nodes/:type/validate`，再调用 `/api/nodes/:type/run`
4. Run Chain 时，前端提交完整 `nodes + edges + targetNodeId` 到 `/api/flows/run`
5. 如果将要运行的链路包含 Dreamina 视频节点且尚未登录，前端会引导 headless 登录，并在成功后继续执行原本的生成动作
6. API 通过 `workflow-core` 解析上游 processor chain，再调用 `dreamina-adapter`
7. 图片节点由 Codex CLI `gpt-image-2` 同步生成本地图片产物，并返回 `provider: codex-cli` / `model: gpt-image-2`
8. 视频节点仍由 Dreamina CLI Seedance 命令提交任务；如果 Dreamina 仍在处理中，节点保持 `querying`，前端用 `/api/tasks/:submitId` 轮询

## Core

`workflow-core` 提供：

- `WORKFLOW_SCHEMA = workflow.document/v1alpha1`
- `NodeDefinition` / `WorkflowDocument` / `WorkflowRunResult`
- starter workflow
- workflow 导入导出与兼容性检查
- 多输入边顺序处理
- pending flow 恢复逻辑

## Adapter

`dreamina-adapter` 提供统一 CLI 适配：

- `discoverNodeDefinitions()`
- `getAdapterStatus()`
- `getDreaminaAuthStatus()`
- `startDreaminaLoginSession()`
- `getDreaminaLoginSession()`
- `logoutDreamina()`
- `validateNodeRun()`
- `runNode()`
- `queryRunResult()`
- `collectArtifacts()`

补充说明：

- `text2image`、`image2image`、`image_upscale` 只调用 Codex CLI，并固定使用 `gpt-image-2`
- Codex 图片节点通过 `codex exec -C <repo> --skip-git-repo-check -s workspace-write -o <last-message> [-i <image> ...] -` 执行；prompt 从 stdin 传入并以 `$imagegen` 开头
- Codex CLI 使用隔离的 `.runtime-private/codex-home/<runId>/<nodeId>/` 作为 `CODEX_HOME`；公开的 `/runtime` 静态目录只暴露上传素材、生成产物和运行日志，不暴露 Codex 凭据
- Dreamina 视频生成命令会把可选 `session` 参数透传给 Dreamina CLI
- 对 Dreamina 视频 CLI 明确支持“留空即走默认值”的模型/分辨率参数，catalog 会保留为空而不是预先填死
- 登录会话现在走 OAuth Device Flow：先执行 `dreamina login --headless` / `dreamina relogin --headless`，再用 `dreamina login checklogin --device_code=...` 轮询完成授权
- `list_task`、`session` 管理子命令目前只记录在本地 CLI 对齐文档中，不暴露到 API / UI
- Dreamina 图片命令不再暴露为节点，也不会作为图片生成 fallback 使用

## API

`studio-api` 默认监听 `127.0.0.1:3100`。根目录的 `npm run dev` / `npm run start` 都只做本机回环访问；需要局域网暴露时使用 `npm run dev:lan` 或 `npm run start:lan`。

`studio-api` 只保留：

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

静态运行产物通过 `/runtime/*` 暴露，其中 `/runtime/codex-home` 显式返回 404，避免把隔离的 Codex 凭据目录误暴露给浏览器。
