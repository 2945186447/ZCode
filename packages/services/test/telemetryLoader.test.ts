import { describe, expect, it } from "vitest";
import { createTelemetryAuthorizationLoader, createTelemetryUserIdLoader } from "../src/node.js";

describe("telemetry OAuth loader isolation", () => {
  it("returns anonymous identity when disabled", async () => {
    const credentialService = {
      load: async () => "should-not-read",
    };

    await expect(
      createTelemetryUserIdLoader(credentialService, { enabled: false })(),
    ).resolves.toBe("");
    await expect(
      createTelemetryAuthorizationLoader(credentialService, { enabled: false })("user"),
    ).resolves.toBeNull();
  });
});
