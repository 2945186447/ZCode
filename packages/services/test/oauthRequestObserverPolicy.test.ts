import { describe, expect, it } from "vitest";
import { shouldEnableOAuthRequestObservers } from "../src/oauth/oauthRequestObserverPolicy.js";

describe("OAuth request observer policy", () => {
  it("disables legacy OAuth observers for the local desktop Host", () => {
    expect(shouldEnableOAuthRequestObservers("desktop-local")).toBe(false);
  });

  it("disables legacy OAuth observers for an attached remote desktop Host", () => {
    expect(shouldEnableOAuthRequestObservers("desktop-attached-remote")).toBe(false);
  });

  it("keeps legacy OAuth observers for standalone services", () => {
    expect(shouldEnableOAuthRequestObservers("standalone-server")).toBe(true);
    expect(shouldEnableOAuthRequestObservers(undefined)).toBe(true);
  });
});
