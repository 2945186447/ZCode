import type { IZCodeAgentService } from "@zcode/services";
import { useServices } from "@/hooks/useServices.js";
import { useWorkspaceServices } from "@/hooks/useWorkspaceServices.js";

export function useZCodeAgentService(
  workspacePath?: string,
  preferredRemoteSessionId?: string | null,
  workspaceIdentity?: string | null,
): IZCodeAgentService {
  const contextServices = useServices();
  const services = useWorkspaceServices(
    workspacePath,
    preferredRemoteSessionId,
    workspaceIdentity,
    undefined,
    {
      forceUnscoped: !workspacePath,
      unscopedServices: workspacePath ? undefined : contextServices,
    },
  );
  return services.zcodeAgentService;
}
