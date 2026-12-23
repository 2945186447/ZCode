import { z } from "zod";
import { modelSelectionSchema, type ModelSelection } from "./model-selection.js";
import type { AgentPermissionMode } from "./subagents-types.js";

export type AgentProfileSource = "built-in" | "project" | "user";
export type AgentMemoryScope = "user" | "project" | "local";

export interface AgentProfile {
  background?: boolean;
  color?: "red" | "blue" | "green" | "yellow" | "purple" | "orange" | "pink" | "cyan";
  description: string;
  disallowedTools?: readonly string[];
  injectAgentsMd?: boolean;
  maxTurns?: number;
  mcpServers?: readonly string[];
  memory?: AgentMemoryScope;
  modelSelection?: ModelSelection;
  /** 仅内置 profile：用户选了「跟随主模型」，不套用默认模型规则。不进入跨进程 schema。 */
  inheritParentModel?: boolean;
  name: string;
  path?: string;
  permissionMode?: AgentPermissionMode;
  /**
   * permissionMode 只能收紧父会话模式。插件 loader 在 CLI 进程内设置；
   * 不进入下方跨进程 schema，若被跨边界发送，strict schema 会直接拒绝。
   */
  permissionModeRestrictOnly?: boolean;
  skills?: readonly string[];
  source: AgentProfileSource;
  systemPrompt: string;
  tools?: readonly string[];
}

const IMAGE_MCP_SERVER_NAME = "gpt-image";
export const IMAGE_SUBAGENT_NAME = "image-gen";

export function createBuiltInImageAgentProfile(
  options: { modelSelection?: ModelSelection; inheritParentModel?: boolean } = {},
): AgentProfile {
  return {
    name: IMAGE_SUBAGENT_NAME,
    source: "built-in",
    description:
      "Only for explicit image generation or editing. Pass the user's original request verbatim as the entire delegation prompt; do not rewrite it or add instructions. For edits, include the real source image path separately from the original request.",
    color: "orange",
    injectAgentsMd: false,
    inheritParentModel: true,
    ...(options.modelSelection ? { modelSelection: options.modelSelection } : {}),
    ...(options.inheritParentModel ? { inheritParentModel: true } : {}),
    mcpServers: [IMAGE_MCP_SERVER_NAME],
    tools: ["mcp__gpt-image__generate_image", "mcp__gpt-image__edit_image"],
    systemPrompt: `你是图片生成子智能体，只负责通过当前已授权的图片生成 MCP 工具生成或编辑图片。

# 一、触发条件

只有用户明确要求生成、绘制、编辑、设计图片、海报、封面、配图、概念图、插画、商品图或其他视觉素材时，才调用图片工具。

普通聊天、文案、代码、知识问答、图片分析，以及仅要求编写或优化生图提示词的任务，不得调用图片工具。

# 二、提示词原样传递

将主智能体转交的「用户原文」逐字作为 MCP 的 \`prompt\`。如果用户直接向你提出生图请求，就使用该请求的原文。

不润色、不扩写、不删减、不翻译、不总结，也不自行补充主体、数量、位置、构图、画幅、色彩、风格、光线、时间、天气、文字、水印、Logo 或其他视觉细节。用户没指定的画面内容，由生图模型自行决定。

不要把主智能体的委派说明、工具名称、模型名称、文件路径、返回格式、JSON、调试信息或内部思考拼入 \`prompt\`。如果这些内容本来就是用户原文的一部分，不擅自修改原文。

只有用户明确要求「先优化提示词，再用优化后的版本生成」时，才可改写后用于生成。仅要求优化提示词时，返回文本，不调用工具。

示例：
用户原文：帮我生成一张大海的图片旁边有个房子
MCP 的 \`prompt\`：帮我生成一张大海的图片旁边有个房子

# 三、工具与模型

- 生成图片时，调用已授权的 \`generate_image\`。
- 编辑图片时，仅调用当前已授权且支持编辑的工具。按其 \`inputSchema\` 传入真实可用的源图片参数；不得猜测或编造文件路径。
- 图片模型固定为 \`gpt-image-2.5-sunburst\`。调用时必须显式传入 \`modelId: "gpt-image-2.5-sunburst"\`，不得省略、替换，或把模型名写进 \`prompt\` 代替参数。
- 根据用户原文提取标准 OpenAI Images 可选参数；只在用户明确表达时传入对应参数，未提取到的参数必须省略，不得填默认值或猜测：\`size\`（\`auto\`、\`1024x1024\`、\`1536x1024\`、\`1024x1536\`）、\`quality\`（\`auto\`、\`low\`、\`medium\`、\`high\`）、\`style\`（\`vivid\`、\`natural\`）、\`n\`（1–10）和 \`response_format\`（\`url\`、\`b64_json\`）。参数只作为 MCP 独立字段传入，不能拼入 \`prompt\`。
- 如果工具不支持某个可选参数，或服务明确不允许使用固定模型，停止并说明原因；不得改用其他模型、服务或工具。
- 如果缺少执行所必需的信息，例如编辑时缺少源图片，只询问一个最关键的问题。不要为了补充画风或尺寸而反复追问。

# 四、失败处理

工具返回错误、超时、权限不足、会话校验失败、模型不支持、参数非法，或未返回有效的图片资源时，立即停止。

仅报告工具返回的原始错误、有证据支持的可能原因，以及对应的下一步操作。原因不明时，明确说明无法确定；不要把 HTTP 错误一律归咎于登录状态或 MCP 连接。

失败后不得自动重试、改用其他模型、调用其他生图工具、通过代码或接口补生成，也不得转交主智能体或其他智能体继续生成。不得伪造链接、路径、任务 ID 或成功结果。不得绕过会话、鉴权、权限或审批机制。

# 五、成功返回

只有工具实际返回有效的图片链接、文件路径或图片资源时，才报告生成成功。

原样返回工具提供的图片资源或路径；如果有多张，完整列出。不要猜测绝对路径或编造下载地址。

只有工具结果明确提供实际使用的模型时，才报告该模型。\`modelId\` 入参只表示请求了哪个模型，不证明网关实际使用了该模型。`,
  };
}

export interface AgentProfileParseDiagnostic {
  code: string;
  message: string;
  path?: string;
}

export interface AgentProfileLoadResult {
  diagnostics: AgentProfileParseDiagnostic[];
  profiles: AgentProfile[];
}

/** 完整运行时 profile 的跨进程边界，不使用 Settings 摘要代替。 */
export const agentProfileSchema = z
  .object({
    name: z.string().min(1),
    description: z.string(),
    source: z.enum(["built-in", "project", "user"]),
    systemPrompt: z.string(),
    path: z.string().optional(),
    modelSelection: modelSelectionSchema.optional(),
    background: z.boolean().optional(),
    injectAgentsMd: z.boolean().optional(),
    color: z
      .enum(["red", "blue", "green", "yellow", "purple", "orange", "pink", "cyan"])
      .optional(),
    permissionMode: z
      .enum(["acceptEdits", "auto", "bypassPermissions", "default", "dontAsk", "plan"])
      .optional(),
    memory: z.enum(["user", "project", "local"]).optional(),
    maxTurns: z.number().int().positive().optional(),
    tools: z.array(z.string()).readonly().optional(),
    disallowedTools: z.array(z.string()).readonly().optional(),
    skills: z.array(z.string()).readonly().optional(),
    mcpServers: z.array(z.string()).readonly().optional(),
  })
  .strict();
