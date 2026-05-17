# Workflow Studio OSS README Screenshot Upgrade Storyboard

## Intent

在现有漫画/插画版 README 的基础上，补充真实界面截图，让读者不仅知道项目能做什么，也能看到打开本地 Studio 后的具体操作路径。

## Visual System

- Reuse existing generated illustration assets in `docs/readme-assets/`.
- Add real screenshots from the local app for concrete walkthrough sections.
- Keep screenshot count focused: one overview, one workflow/import or canvas editing shot, one node/result detail shot, one runtime/login shot if readable.

## Draft Image Slots

- `screenshot-studio-overview.png`: local Studio starter canvas overview.
- `screenshot-workflow-import.png`: imported example workflow or workflow canvas with richer node structure.
- `screenshot-node-detail.png`: focused node/card detail showing prompt, parameters, run controls, and output preview area.
- `screenshot-system-status.png`: runtime/account modal or side status card, cropped to avoid overemphasizing account-specific details.

## Final Image Slots

- `images/hero.png`: existing generated hero illustration.
- `images/screenshot-starter-canvas.png`: real starter canvas screenshot, account-specific status values visually masked with a neutral runtime card.
- `images/screenshot-node-card.png`: readable Story Video node-card detail captured from a cloned live DOM node.
- `images/screenshot-imported-workflow.png`: real imported `three-image-branching.workflow.json` canvas screenshot, account-specific status values visually masked with a neutral runtime card.
- `images/highlights.png`: existing generated capability board.
- `images/architecture.png`: existing generated architecture diagram.
- `images/workflow.png`: existing generated execution-flow diagram.
- `images/quick-start.png`: existing generated setup/checklist illustration.

No new `$imagegen` asset was required in this run. The visual gap was concrete UI evidence, so the new assets are screenshots from the local app.

## README Direction

Use generated illustrations for concept-level sections:

- hero
- capability board
- architecture map
- execution flow
- quick start

Use screenshots for demo-level sections:

- first screen
- editing and connecting nodes
- import/export workflow JSON
- runtime/login and task feedback
