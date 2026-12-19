import { describe, expect, it, vi } from "vitest";
import { createMarketingTouchService } from "../src/marketing-touch/marketingTouchService.js";

const baseOptions = () => ({
  apiClient: { request: vi.fn() } as never,
  getToken: vi.fn(async () => "token"),
  getDeviceMid: () => "00000000-0000-4000-8000-000000000000",
  baseUrl: "https://example.test",
  appVersion: "test",
});

describe("marketing touch desktop isolation", () => {
  it("does not query or report when disabled", async () => {
    const options = baseOptions();
    const service = createMarketingTouchService({ ...options, enabled: false });

    const snapshot = await service.query({ locale: "zh-CN" });
    await service.report({
      locale: "zh-CN",
      scope: snapshot.scope,
      campaignId: "campaign",
      actionType: "cancel",
    });

    expect(options.apiClient.request).not.toHaveBeenCalled();
  });
});
