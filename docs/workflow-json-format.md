# Workflow JSON Format

## 顶层结构

```json
{
  "schema": "workflow.document/v1alpha1",
  "version": 1,
  "meta": {
    "id": "starter-text-to-image",
    "title": "Starter Text To Image",
    "summary": "Minimal starter graph with a prompt, one Codex gpt-image-2 generator, and one image output.",
    "tags": ["starter", "text2image"],
    "difficulty": "starter",
    "intendedShowcase": "Minimal Codex image authoring example",
    "createdWith": {
      "app": "Vibe Workflow Studio",
      "cliVersion": null,
      "wrapperVersion": null
    },
    "requirements": {
      "nodeTypes": ["input_text", "text2image", "output_image"],
      "cliVersion": null,
      "wrapperVersion": null
    }
  },
  "viewport": { "x": 0, "y": 0, "zoom": 1 },
  "nodes": [],
  "edges": [],
  "groups": []
}
```

## 设计原则

- 作者态优先，不保存运行结果
- 可读、可 diff、可手写
- 多输入句柄在存在多个入边时必须显式保存 `order`
- 保留 `meta.requirements`、`groups`、`viewport`
- processor 节点的 `params` 可以保存 CLI 透传参数，例如 Dreamina 视频节点的 `session`
- Codex 图片节点只保存 Codex 需要的作者态参数，例如 `ratio` 或编辑提示；不保存 Dreamina 图片模型、分辨率或轮询参数
- 对 Dreamina 视频 CLI 自带默认值的字段，优先省略而不是写死，这样导入后仍然跟随本机 CLI 默认语义

## 节点结构

```json
{
  "id": "generator",
  "nodeType": "text2image",
  "position": { "x": 420, "y": 80 },
  "label": "Hero Generator",
  "note": "Optional author note.",
  "params": { "ratio": "16:9" },
  "values": {}
}
```

字段说明：

- `id` 在文件内唯一
- `nodeType` 必须匹配当前 catalog 中的节点类型
- `position` 是画布坐标，不影响执行语义
- `label`、`note` 是作者态说明
- `params` 保存节点参数
- `values` 保存输入节点的作者态值

媒体输入节点可以在 `values.assetRef` 中保存素材引用。导入时只有包含可访问 `assetId`、`localPath` 和 `previewUrl` 的引用会恢复成运行态素材；占位或不可访问素材需要重新上传后再运行。

## 边结构

```json
{
  "id": "edge_1",
  "source": "prompt",
  "sourceHandle": "text",
  "target": "generator",
  "targetHandle": "prompt"
}
```

多输入句柄示例：

```json
{
  "id": "edge_2",
  "source": "reference_a",
  "sourceHandle": "image",
  "target": "merge",
  "targetHandle": "images",
  "order": 0
}
```

导入时会校验节点是否存在、handle 是否有效、数据类型是否兼容，以及多输入边的 `order` 是否完整且不重复。

## 节点分类

- `input`
- `processor`
- `output`

## 不落盘内容

- `execution.status`
- `submitId`
- `runId`
- `artifacts`
- `error`
- `cliArgs`
- `health`
- `result`

## 文件名

导出文件统一使用 `.workflow.json` 后缀。
