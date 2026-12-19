import { describe, expect, it } from "vitest";
import { createTelemetryAuthorizationLoader, createTelemetryUserIdLoader } from "../src/node.js";

describe("remote telemetry OAuth isolation", () => {
  it("keeps remote telemetry anonymous when OAuth loading is disabled", async () => {
    const credentialService = { load: async () => "must-not-read" };
    await expect(
      createTelemetryUserIdLoader(credentialService, { enabled: false })(),
    ).resolves.toBe("");
    await expect(
      createTelemetryAuthorizationLoader(credentialService, { enabled: false })("user"),
    ).resolves.toBeNull();
  });
});
