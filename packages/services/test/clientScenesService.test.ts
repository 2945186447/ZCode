import { describe, expect, it, vi } from "vitest";
import { createClientScenesService } from "../src/client-scenes/clientScenesService.js";

describe("client scenes desktop isolation", () => {
  it("returns no official scenes without calling the API when disabled", async () => {
    const request = vi.fn();
    const service = createClientScenesService({
      apiClient: { request } as never,
      enabled: false,
    });

    await expect(service.list()).resolves.toEqual({ code: 200, msg: "", data: [] });
    expect(request).not.toHaveBeenCalled();
  });
});
