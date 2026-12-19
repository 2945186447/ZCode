import type { ServiceAuthorityMode } from "@zcode/shared";

export function shouldEnableOAuthRequestObservers(
  serviceAuthorityMode: ServiceAuthorityMode | undefined,
): boolean {
  return (
    serviceAuthorityMode !== "desktop-local" && serviceAuthorityMode !== "desktop-attached-remote"
  );
}
