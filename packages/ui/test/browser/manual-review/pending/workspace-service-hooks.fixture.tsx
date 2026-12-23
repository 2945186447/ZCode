import { useState } from "react";
import { createRoot } from "react-dom/client";
import type { IServiceAccessor } from "@zcode/services";
import { useOnboardingRecordService } from "@/hooks/useOnboardingRecordService.js";
import { ServiceProvider } from "@/hooks/useServices.js";
import { useZCodeAgentService } from "@/hooks/useZCodeAgentService.js";
import { useZCodeSessionService } from "@/hooks/useZCodeSessionService.js";
import { useZCodeTaskService } from "@/hooks/useZCodeTaskService.js";
import { TabStoreProvider } from "@/store/TabStoreProvider.js";
import { useRemoteWorkspaceSessionStore } from "@/store/remoteWorkspaceSessionStore.js";

function fixtureServices(owner: string) {
  return {
    zcodeAgentService: { owner },
    zcodeSessionService: { owner },
    zcodeTaskService: { owner },
  };
}

const context = fixtureServices("context");
const base = fixtureServices("base");
const remote = fixtureServices("remote");
const record = {};
const path = "/same-path";
const identity = "ssh:fixture:/same-path";
const sessionId = "attachment";
const registry = useRemoteWorkspaceSessionStore.getState();
registry.registerBaseServices(base as unknown as IServiceAccessor);
registry.registerSession({
  sessionId,
  workspacePath: path,
  workspaceIdentity: identity,
  services: remote as unknown as IServiceAccessor,
});
registry.bindWorkspaceIdentity(identity, sessionId);

function OnboardingProbe() {
  const service = useOnboardingRecordService();
  return (
    <output data-testid="record">
      {service === record ? "present" : service === null ? "absent" : "unexpected"}
    </output>
  );
}

function RoutingProbe() {
  const [scope, setScope] = useState("context");
  const workspace = scope === "context" ? undefined : scope === "empty" ? "" : path;
  const remoteIdentity =
    scope === "local" ? undefined : scope === "waiting" ? "ssh:other:/same-path" : identity;
  const preferredSessionId =
    scope === "preferred" || scope === "context" || scope === "empty" ? sessionId : undefined;
  const task = useZCodeTaskService(workspace, preferredSessionId, remoteIdentity);
  const session = useZCodeSessionService(workspace, preferredSessionId, remoteIdentity);
  const agent = useZCodeAgentService(workspace, preferredSessionId, remoteIdentity);
  const owner = (service: object) => {
    const value = (service as { owner?: unknown }).owner;
    return typeof value === "string" ? value : "disconnected";
  };
  return (
    <>
      {["context", "empty", "local", "remote", "preferred", "waiting"].map((value) => (
        <button key={value} onClick={() => setScope(value)}>
          {value}
        </button>
      ))}
      <output data-testid="owners">{[task, session, agent].map(owner).join(",")}</output>
      <OnboardingProbe />
    </>
  );
}

const params = new URLSearchParams(location.search);
const services = (params.has("record")
  ? { ...context, onboardingRecordService: record }
  : context) as unknown as IServiceAccessor;
const scoped = (
  <ServiceProvider services={services}>
    <RoutingProbe />
  </ServiceProvider>
);
createRoot(document.getElementById("root")!).render(
  params.has("no-service") ? (
    <OnboardingProbe />
  ) : params.has("tab-store") ? (
    <TabStoreProvider>{scoped}</TabStoreProvider>
  ) : (
    scoped
  ),
);
