import { describe, expect, it, vi } from "vitest";
import { createSessionId, type ModelOptions, type ModelSelection } from "@zcode/contracts";
import { createTestAgentRuntime } from "./test-agent-runtime.js";
import { createTestModelFactory } from "./test-runtime-model.js";
import { createTestSessionEventStore } from "./test-event-store.js";

const parent = {
  providerId: "account:bigmodel-individual-coding-plan",
  modelId: "GLM-5.4",
  options: { reasoningLevel: "high" },
};
const FLASH = "GLM-5.3-Flash";

type ObservedModel = Omit<ModelSelection, "options"> & { options: ModelOptions };

/** 通过 Agent tool 起真实 child，比较父、子两次模型请求实际使用的模型。 */
async function runChild(input: {
  parent: ModelSelection;
  subagentType: "Explore" | "general-purpose";
  inheritParent?: boolean;
  explicit?: ModelSelection;
  executionSelection?: ModelSelection;
  overrideChild?: boolean;
}) {
  const resolveEffectiveModelSelection = vi.fn((selection: ModelSelection) => ({
    effectiveSelection: selection,
  }));
  const modelFactoryCalls = vi.fn();
  const observed: { parent?: ObservedModel; child?: ObservedModel; tools?: string[] } = {};
  const usage = { inputTokens: 1, outputTokens: 1, totalTokens: 2 };
  const runtime = createTestAgentRuntime(
    createSessionId(`builtin-model-${input.subagentType}`),
    {
      mode: "yolo",
      workingDirectory: "/workspace/project",
      modelSelection: input.parent,
      subagents: {
        ...(input.inheritParent ? { builtInModelInheritParent: [input.subagentType] } : {}),
        ...(input.explicit
          ? { builtInModelSelectionOverrides: { [input.subagentType]: input.explicit } }
          : {}),
      },
    },
    {
      eventStore: createTestSessionEventStore(),
      resolveEffectiveModelSelection,
      modelFactory: createTestModelFactory({
        onCreate: modelFactoryCalls,
        async generateText(request, observation) {
          const metadata = observation.invocationContext?.metadata as
            | { querySource?: string }
            | undefined;
          if (metadata?.querySource === "subagent") {
            observed.child = observation.model;
            observed.tools = (request.tools ?? []).map((tool: { name: string }) => tool.name);
            return { finishReason: "stop", text: "child done", usage };
          }
          if (!observed.parent) {
            observed.parent = observation.model;
            return {
              finishReason: "tool-calls",
              text: "",
              usage,
              toolCalls: [
                {
                  id: "call_child",
                  name: "Agent",
                  input: {
                    description: "Research",
                    prompt: "Research code",
                    subagent_type: input.subagentType,
                  },
                },
              ],
            };
          }
          return { finishReason: "stop", text: "done", usage };
        },
      }),
    },
  );
  try {
    if (input.executionSelection) {
      await runtime.executeTurn("Run the child.", undefined, {
        intent: {
          sourceCommandId: "builtin-model-execution-selection",
          kind: "sendText",
          requestedDelivery: "start-now",
          modelSelection: input.executionSelection,
        },
        modelExecution: {
          selectionScope: "execution",
          ...(input.overrideChild
            ? { subagents: { foregroundModel: "submission", background: "deny" } }
            : {}),
        },
      });
    } else {
      await runtime.executeTurn("Run the child.");
    }
    return { observed, resolveEffectiveModelSelection, modelFactoryCalls };
  } finally {
    await runtime.close();
  }
}

describe("内置子智能体默认模型继承", () => {
  it.each([
    ["Explore", "GLM-5.4"],
    ["general-purpose", "GLM-5.3"],
  ] as const)("%s 直接复用 Coding Plan 的 %s 及实际选项", async (subagentType, modelId) => {
    // 父档位由 model factory 补齐，不在会话保存的 Selection 上。
    const selection = { providerId: parent.providerId, modelId };
    const { observed, resolveEffectiveModelSelection, modelFactoryCalls } = await runChild({
      parent: selection,
      subagentType,
    });
    expect(observed.parent).toMatchObject({ ...selection, options: { reasoningLevel: "high" } });
    expect(observed.child).toEqual(observed.parent);
    expect(resolveEffectiveModelSelection).not.toHaveBeenCalled();
    expect(modelFactoryCalls).toHaveBeenCalledTimes(1);
  });

  it("Explore 默认继承与旧「跟随主模型」设置的结果一致，工具仍只读", async () => {
    const defaults = await runChild({ parent, subagentType: "Explore" });
    const inherited = await runChild({ parent, subagentType: "Explore", inheritParent: true });
    expect(defaults.observed.child).toMatchObject(parent);
    expect(inherited.observed.child).toEqual(defaults.observed.child);
    expect(inherited.resolveEffectiveModelSelection).not.toHaveBeenCalled();
    expect(defaults.observed.tools?.length).toBeGreaterThan(0);
    expect(inherited.observed.tools).toEqual(defaults.observed.tools);
    expect(defaults.observed.tools).not.toContain("Edit");
    expect(defaults.observed.tools).not.toContain("Write");
  });

  it("Flash 仍可显式选择，并通过公共解析器", async () => {
    const explicit = {
      providerId: parent.providerId,
      modelId: FLASH,
      options: { reasoningLevel: "low" },
    };
    const { observed, resolveEffectiveModelSelection } = await runChild({
      parent,
      subagentType: "Explore",
      explicit,
    });
    expect(resolveEffectiveModelSelection).toHaveBeenCalledExactlyOnceWith(explicit);
    expect(observed.child).toMatchObject(explicit);
  });

  const executionSelection = {
    providerId: "account:zai-individual-coding-plan",
    modelId: "GLM-5.3",
    options: { reasoningLevel: "low" },
  };

  it("没有显式覆盖时继承实际执行模型，而不是会话保存的模型", async () => {
    const { observed, resolveEffectiveModelSelection } = await runChild({
      parent,
      subagentType: "general-purpose",
      executionSelection,
    });
    expect(observed.parent).toMatchObject(executionSelection);
    expect(observed.child).toEqual(observed.parent);
    expect(resolveEffectiveModelSelection).not.toHaveBeenCalled();
  });

  it("执行级模型 override 优先于已保存的显式覆盖", async () => {
    const { observed, resolveEffectiveModelSelection } = await runChild({
      parent,
      subagentType: "Explore",
      explicit: { providerId: parent.providerId, modelId: FLASH },
      executionSelection,
      overrideChild: true,
    });
    expect(observed.parent).toMatchObject(executionSelection);
    expect(observed.child).toMatchObject(executionSelection);
    expect(resolveEffectiveModelSelection).not.toHaveBeenCalled();
  });
});
