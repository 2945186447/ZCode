import { describe, expect, it, vi } from "vitest";
import { createCodingPlanSubscriptionService } from "../src/coding-plan-subscription/codingPlanSubscriptionService.js";

describe("coding plan subscription desktop isolation", () => {
  it("does not fetch force-update config on desktop", async () => {
    const request = vi.fn();
    const service = createCodingPlanSubscriptionService({
      apiClient: { request } as never,
      serviceAuthorityMode: "desktop-local",
      loadOAuthAccountMaterial: vi.fn(async () => null),
      credentialService: { load: vi.fn(async () => null) },
    });

    await expect(service.getForceUpdateConfig()).resolves.toBeNull();
    await expect(service.getModelContextBudgetStrategy()).resolves.toBeDefined();
    expect(request).not.toHaveBeenCalled();
  });
});
