import { describe, expect, it } from "vitest";
import {
  WORKFLOW_SCHEMA,
  buildWorkflowDownloadPayload,
  createDefaultParams,
  prepareStarterWorkflowDocument,
  prepareWorkflowDocumentImport,
  resolveNodeParamRules,
  type AdapterStatus,
  type NodeDefinition,
} from "../src/index.js";

const definitions: Record<string, NodeDefinition> = {
  input_text: {
    name: "input_text",
    title: "Input: Text",
    category: "input",
    description: "Text input.",
    inputs: [],
    outputs: [{ id: "text", label: "Text", type: "text" }],
    params: [],
    defaults: {},
    outputMode: "text",
    wrapperAvailable: false,
    rawCliAvailable: false,
    constraints: {},
    warnings: [],
  },
  input_image: {
    name: "input_image",
    title: "Input: Image",
    category: "input",
    description: "Image input.",
    inputs: [],
    outputs: [{ id: "image", label: "Image", type: "image" }],
    params: [],
    defaults: {},
    outputMode: "image",
    wrapperAvailable: false,
    rawCliAvailable: false,
    constraints: {},
    warnings: [],
  },
  text2image: {
    name: "text2image",
    title: "Text to Image",
    category: "processor",
    description: "Processor node.",
    inputs: [{ id: "prompt", label: "Prompt", type: "text", required: true }],
    outputs: [{ id: "image", label: "Image", type: "image" }],
    params: [
      { key: "ratio", label: "Ratio", type: "select", choices: ["1:1", "16:9"], default: "1:1" },
    ],
    defaults: { ratio: "1:1" },
    outputMode: "image",
    wrapperAvailable: false,
    rawCliAvailable: true,
    constraints: {
      provider: "codex-cli",
      runtime: "codex-cli",
      model: "gpt-image-2",
    },
    warnings: [],
    provider: "codex-cli",
    runtime: "codex-cli",
    model: "gpt-image-2",
  },
  output_image: {
    name: "output_image",
    title: "Display: Image",
    category: "output",
    description: "Image output.",
    inputs: [{ id: "image", label: "Image", type: "image", required: true }],
    outputs: [],
    params: [],
    defaults: {},
    outputMode: "image",
    wrapperAvailable: false,
    rawCliAvailable: false,
    constraints: {},
    warnings: [],
  },
};

const status: AdapterStatus = {
  backendReady: true,
  cliFound: true,
  cliPath: "/usr/local/bin/dreamina",
  cliVersion: "1.0.0",
  wrapperVersion: 42,
  adapterName: "dreamina",
  logDirectory: "/tmp/logs",
  auth: {
    loggedIn: true,
    credits: {
      vipCredit: 0,
      giftCredit: 100,
      purchaseCredit: 0,
      totalCredit: 100,
    },
    lastCheckedAt: "2026-04-13T00:00:00.000Z",
    message: null,
  },
};
const LEGACY_SCHEMA = ["dreamina", "workflow/v1alpha1"].join(".");

describe("workflow-core", () => {
  it("boots a starter workflow and round-trips through export/import", () => {
    const starter = prepareStarterWorkflowDocument(definitions, status);
    expect(starter.ok).toBe(true);
    if (!starter.ok) {
      return;
    }

    const payload = buildWorkflowDownloadPayload({
      nodes: starter.workflow.nodes,
      edges: starter.workflow.edges,
      meta: starter.workflow.meta,
      groups: starter.workflow.groups,
      viewport: starter.workflow.viewport,
      definitions,
      status,
    });

    expect(payload.document.schema).toBe(WORKFLOW_SCHEMA);
    expect(payload.filename).toBe("starter-text-to-image.workflow.json");

    const imported = prepareWorkflowDocumentImport(JSON.parse(payload.json), definitions, status);
    expect(imported.ok).toBe(true);
    if (!imported.ok) {
      return;
    }

    expect(imported.workflow.nodes.map((node) => node.data.nodeType)).toEqual(["input_text", "text2image", "output_image"]);
  });

  it("imports legacy files by skipping invalid and extra single-input edges", () => {
    const imported = prepareWorkflowDocumentImport(
      {
        schema: WORKFLOW_SCHEMA,
        version: 1,
        meta: {
          id: "legacy-invalid-edges",
          title: "Legacy Invalid Edges",
          requirements: { nodeTypes: ["input_text", "input_image", "text2image"] },
        },
        nodes: [
          { id: "prompt_a", nodeType: "input_text", position: { x: 0, y: 0 }, params: {}, values: { text: "A" } },
          { id: "prompt_b", nodeType: "input_text", position: { x: 0, y: 120 }, params: {}, values: { text: "B" } },
          { id: "image_a", nodeType: "input_image", position: { x: 0, y: 240 }, params: {}, values: {} },
          { id: "generator", nodeType: "text2image", position: { x: 360, y: 0 }, params: {}, values: {} },
        ],
        edges: [
          { id: "valid_prompt", source: "prompt_a", sourceHandle: "text", target: "generator", targetHandle: "prompt" },
          { id: "bad_type", source: "image_a", sourceHandle: "image", target: "generator", targetHandle: "prompt" },
          { id: "extra_prompt", source: "prompt_b", sourceHandle: "text", target: "generator", targetHandle: "prompt" },
        ],
      },
      definitions,
      status,
    );

    expect(imported.ok).toBe(true);
    if (!imported.ok) {
      return;
    }
    expect(imported.workflow.edges.map((edge) => edge.id)).toEqual(["valid_prompt"]);
    expect(imported.workflow.warnings).toEqual(
      expect.arrayContaining([
        expect.stringContaining("Skipped workflow edge bad_type"),
        expect.stringContaining("Skipped workflow edge extra_prompt"),
      ]),
    );
  });

  it("rejects the legacy workflow schema", () => {
    const imported = prepareWorkflowDocumentImport(
      {
        schema: LEGACY_SCHEMA,
        version: 1,
        nodes: [],
        edges: [],
      },
      definitions,
      status,
    );

    expect(imported.ok).toBe(false);
    if (imported.ok) {
      return;
    }
    expect(imported.error).toContain("Unsupported workflow schema");
  });

  it("uses Codex image defaults for starter params", () => {
    const codexTextToImage: NodeDefinition = {
      ...definitions.text2image,
      params: [
        { key: "ratio", label: "Ratio", type: "select", choices: ["1:1", "16:9"], default: "16:9" },
      ],
      defaults: { ratio: "16:9" },
    };

    expect(createDefaultParams(codexTextToImage)).toEqual({
      ratio: "16:9",
    });
  });

  it("does not force frames2video video_resolution when the CLI model default should apply", () => {
    const framesToVideo: NodeDefinition = {
      name: "frames2video",
      title: "Frames to Video",
      category: "processor",
      description: "Processor node.",
      inputs: [
        { id: "first", label: "First", type: "image", required: true },
        { id: "last", label: "Last", type: "image", required: true },
        { id: "prompt", label: "Prompt", type: "text", required: true },
      ],
      outputs: [{ id: "video", label: "Video", type: "video" }],
      params: [
        { key: "duration", label: "Duration", type: "number", default: 5 },
        { key: "video_resolution", label: "Resolution", type: "select", choices: ["720p", "1080p"] },
        { key: "model_version", label: "Model", type: "select", choices: ["3.0", "seedance2.0fast"], default: "seedance2.0fast" },
        { key: "poll", label: "Poll", type: "number", default: 1800 },
      ],
      defaults: { duration: 5, model_version: "seedance2.0fast", poll: 1800 },
      outputMode: "json",
      wrapperAvailable: true,
      rawCliAvailable: true,
      constraints: {
        modelRules: {
          "3.0": { duration: [3, 10], video_resolution: ["720p", "1080p"] },
          "seedance2.0fast": { duration: [4, 15], video_resolution: ["720p"] },
        },
      },
      warnings: [],
    };

    expect(createDefaultParams(framesToVideo)).toEqual({
      duration: 5,
      model_version: "seedance2.0fast",
      poll: 1800,
    });
  });

  it("narrows text2video resolution choices from the selected model", () => {
    const textToVideo: NodeDefinition = {
      name: "text2video",
      title: "Text to Video",
      category: "processor",
      description: "Processor node.",
      inputs: [{ id: "prompt", label: "Prompt", type: "text", required: true }],
      outputs: [{ id: "video", label: "Video", type: "video" }],
      params: [
        { key: "duration", label: "Duration", type: "number", default: 5 },
        { key: "video_resolution", label: "Resolution", type: "select", choices: ["720p", "1080p"] },
        {
          key: "model_version",
          label: "Model",
          type: "select",
          choices: ["seedance2.0", "seedance2.0fast", "seedance2.0_vip", "seedance2.0fast_vip"],
          default: "seedance2.0fast",
        },
        { key: "poll", label: "Poll", type: "number", default: 1800 },
      ],
      defaults: { duration: 5, model_version: "seedance2.0fast", poll: 1800 },
      outputMode: "json",
      wrapperAvailable: true,
      rawCliAvailable: true,
      constraints: {
        modelRules: {
          "seedance2.0": { duration: [4, 15], video_resolution: ["720p"] },
          "seedance2.0fast": { duration: [4, 15], video_resolution: ["720p"] },
          "seedance2.0_vip": { duration: [4, 15], video_resolution: ["720p", "1080p"] },
          "seedance2.0fast_vip": { duration: [4, 15], video_resolution: ["720p"] },
        },
      },
      warnings: [],
    };

    const fastResolution = resolveNodeParamRules(textToVideo, {
      model_version: "seedance2.0fast",
      video_resolution: "1080p",
      duration: 5,
    });
    expect(fastResolution.paramStates.video_resolution?.choices).toEqual(["720p"]);
    expect(fastResolution.params.video_resolution).toBe("720p");

    const vipResolution = resolveNodeParamRules(textToVideo, {
      model_version: "seedance2.0_vip",
      video_resolution: "1080p",
      duration: 5,
    });
    expect(vipResolution.paramStates.video_resolution?.choices).toEqual(["720p", "1080p"]);
    expect(vipResolution.params.video_resolution).toBe("1080p");
  });

  it("narrows multimodal2video resolution choices from the selected model", () => {
    const multimodalToVideo: NodeDefinition = {
      name: "multimodal2video",
      title: "Multimodal to Video",
      category: "processor",
      description: "Processor node.",
      inputs: [
        { id: "image", label: "Images", type: "image", multiple: true },
        { id: "video", label: "Videos", type: "video", multiple: true },
        { id: "audio", label: "Audio", type: "audio", multiple: true },
        { id: "prompt", label: "Prompt", type: "text" },
      ],
      outputs: [{ id: "video", label: "Video", type: "video" }],
      params: [
        { key: "duration", label: "Duration", type: "number", default: 5 },
        { key: "video_resolution", label: "Resolution", type: "select", choices: ["720p", "1080p"] },
        {
          key: "model_version",
          label: "Model",
          type: "select",
          choices: ["seedance2.0", "seedance2.0fast", "seedance2.0_vip", "seedance2.0fast_vip"],
        },
        { key: "poll", label: "Poll", type: "number", default: 1800 },
      ],
      defaults: { duration: 5, poll: 1800 },
      outputMode: "json",
      wrapperAvailable: true,
      rawCliAvailable: true,
      constraints: {
        modelRules: {
          "seedance2.0": { duration: [4, 15], video_resolution: ["720p"] },
          "seedance2.0fast": { duration: [4, 15], video_resolution: ["720p"] },
          "seedance2.0_vip": { duration: [4, 15], video_resolution: ["720p", "1080p"] },
          "seedance2.0fast_vip": { duration: [4, 15], video_resolution: ["720p"] },
        },
      },
      warnings: [],
    };

    const unspecifiedModelResolution = resolveNodeParamRules(multimodalToVideo, {});
    expect(unspecifiedModelResolution.paramStates.video_resolution?.choices).toEqual(["720p", "1080p"]);

    const fastResolution = resolveNodeParamRules(multimodalToVideo, {
      model_version: "seedance2.0fast",
      video_resolution: "1080p",
      duration: 5,
    });
    expect(fastResolution.paramStates.video_resolution?.choices).toEqual(["720p"]);
    expect(fastResolution.params.video_resolution).toBe("720p");

    const vipResolution = resolveNodeParamRules(multimodalToVideo, {
      model_version: "seedance2.0_vip",
      video_resolution: "1080p",
      duration: 5,
    });
    expect(vipResolution.paramStates.video_resolution?.choices).toEqual(["720p", "1080p"]);
    expect(vipResolution.params.video_resolution).toBe("1080p");
  });
});
