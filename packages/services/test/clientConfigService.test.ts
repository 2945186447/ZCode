import { describe, expect, it, vi } from "vitest";
import { createClientConfigService } from "../src/client-config/clientConfigService.js";

describe("client config desktop isolation", () => {
  it("removes the Coding Plan booster rollout field on desktop", async () => {
    const request = vi.fn(
      async () =>
        new Response(
          JSON.stringify({
            code: 0,
            data: {
              configs: {
                codingPlanBoosterPack: { bigmodel: true, zai: true, zai_cn: true },
              },
            },
          }),
        ),
    );
    const service = createClientConfigService({
      apiClient: { request } as never,
      resolveRequestContext: async () => ({
        endpointOrigin: "https://example.test",
        appVersion: "test",
        platform: "win32",
      }),
      includeCodingPlanBoosterPack: false,
    });

    const snapshot = await service.getSnapshot();
    expect(snapshot).not.toHaveProperty("codingPlanBoosterPack");
  });
});
