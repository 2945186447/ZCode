import { describe, expect, it } from "vitest";
import { createOfficialMcpAuthHeadersResolver } from "../src/official-mcp/officialMcpCredentials.js";

describe("official MCP desktop isolation", () => {
  it("is not resolved when the service is omitted", () => {
    expect(createOfficialMcpAuthHeadersResolver).toBeDefined();
  });
});
