import { describe, expect, it, vi } from "vitest";
import { createFeedbackService } from "../src/feedback/feedbackService.js";

function createOptions() {
  return {
    apiClient: { request: vi.fn() } as never,
    credentialService: {
      load: vi.fn(async () => "zcode-jwt"),
      saveIfAbsent: vi.fn(),
      deleteIfEquals: vi.fn(),
    },
    oauthService: {} as never,
    apiBaseUrl: "https://example.test/api/v1",
  };
}

describe("feedback desktop isolation", () => {
  it("does not send feedback requests when disabled", async () => {
    const options = createOptions();
    const service = createFeedbackService({ ...options, enabled: false });

    await expect(service.create({ title: "title", description: "description" })).rejects.toThrow(
      "feedback.unavailable",
    );
    await expect(service.list()).resolves.toEqual({ items: [], total: 0 });
    await expect(service.get("ticket")).rejects.toThrow("feedback.unavailable");
    await expect(service.comment("ticket", "comment")).rejects.toThrow("feedback.unavailable");
    expect(options.apiClient.request).not.toHaveBeenCalled();
  });
});
