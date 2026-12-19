import { describe, expect, it } from "vitest";
import { createUnsupportedHighspeedCardService } from "../src/highspeed/highspeedCardService.js";

describe("unsupported highspeed card service", () => {
  it("fails closed without using a transport", async () => {
    const service = createUnsupportedHighspeedCardService();

    await expect(
      service.prepareTurn({ taskId: "task", providerId: "provider", model: "model" }),
    ).resolves.toEqual({ kind: "fallback", reason: "unavailable", nextDrawAt: null });
    await expect(service.getSnapshot()).resolves.toEqual({
      card: null,
      nextDrawAt: null,
      drawing: false,
    });
    await expect(service.invalidateCard("card")).resolves.toBe(false);
    await expect(service.getCurrentOwnerKey()).resolves.toBeNull();
    await expect(service.healthy("card")).rejects.toThrow("highspeed.unavailable");
  });
});
