import { describe, expect, it, vi } from "vitest";
import { createUsageStatsService } from "../src/usage-stats/usageStatsService.js";

function createOptions() {
  return {
    apiClient: { request: vi.fn() } as never,
    loadOAuthAccountMaterial: vi.fn(async () => null),
    accountRequestAuthService: {} as never,
    zcodeAgentService: { getAppUsageStats: vi.fn(async () => ({ totalTokens: 0 })) } as never,
    officialMcpCredentialSource: undefined,
  };
}

describe("usage stats desktop isolation", () => {
  it("keeps local app usage while blocking official quota calls", async () => {
    const options = createOptions();
    const service = createUsageStatsService({ ...options, serviceAuthorityMode: "desktop-local" });

    await expect(service.getAppUsageSnapshot({ range: "today" } as never)).resolves.toEqual({
      totalTokens: 0,
    });
    await expect(service.getEntitlementSnapshot()).rejects.toThrow("coding_plan_usage_unavailable");
    await expect(
      service.getCodingPlanUsageSnapshot({
        preferredProviderId: "builtin:zai-coding-plan",
      } as never),
    ).rejects.toThrow("coding_plan_usage_unavailable");
    expect(options.apiClient.request).not.toHaveBeenCalled();
  });
});
