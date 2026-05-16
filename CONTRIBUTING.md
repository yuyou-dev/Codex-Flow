# Contributing

## Local Setup

```bash
npm install
```

本地依赖要求与 README 保持一致：Node.js 20+、npm 10+、可用 `python3`，以及已登录的 Codex CLI。视频节点和 `npm run verify:local` 还需要 Dreamina CLI。

如果只改文档，可以不启动开发服务；如果改到 UI、API、adapter 或 workflow 行为，日常开发使用：

```bash
npm run dev
```

默认开发端口只监听 `127.0.0.1`：

- Web: `3000`
- API: `3100`

提交变更前请先确认这两个端口空闲。需要局域网访问时使用 `npm run dev:lan`；构建后预览的局域网模式使用 `npm run start:lan`。

## Pull Request Expectations

- 尽量把改动控制在单一边界内
- 保持 `workflow-core` 的中性抽象，不把 Dreamina 细节泄漏进去
- Dreamina 相关逻辑放在 `dreamina-adapter`
- 当公共行为、仓库工作流或上手流程变化时，同步更新文档
- 不提交 `.runtime/`、`.runtime-private/`、`logs/`、生成媒体、账号状态、OAuth device code 或本地凭据路径
- 不提交生成文档工作区、临时草稿或未整理的本地截图作为公共文档入口

## Verification Before Review

提交 PR 前请至少运行一次：

```bash
npm run ci:verify
```

`npm run ci:verify` 是 GitHub runner 安全的验证入口，不执行 Dreamina CLI help audit。涉及 Dreamina CLI、登录、视频节点或 CLI help 行为时，请额外运行：

```bash
npm run verify:local
```

`npm run verify:local` 会执行 `audit:cli-help`，因此需要 Dreamina CLI 可用。无法运行本地完整验证时，请在 PR 里说明缺失的本地依赖和已运行的替代检查。

如果改动涉及 UI、CLI 或示例 workflow，请补充手动验证说明或截图。

## Reporting Issues

请优先使用 issue templates 提交 bug 和 feature request，方便附带复现步骤、workflow JSON 和运行环境信息。提交前请删掉访问令牌、OAuth device code、账号余额、私有素材路径和不应公开的生成结果。
