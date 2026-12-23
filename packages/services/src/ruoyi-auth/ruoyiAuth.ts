import type { Event } from "@zcode/rpc";
import { ServiceChannels } from "@zcode/shared";
import { createServiceDescriptor } from "../descriptors.js";
import type { RuoyiGatewayConfigSnapshot } from "./ruoyiGatewayConfigService.js";

export interface RuoyiLoginInput {
  username: string;
  password: string;
}

export type RuoyiSessionResult =
  | { status: "authenticated"; displayName: string }
  | { status: "anonymous" }
  | { status: "unavailable" };

export type RuoyiLoginResult = {
  ok: boolean;
  message?: string;
  displayName?: string;
};

export interface IRuoyiAuthService {
  readonly onDidInvalidateSession: Event<void>;
  restoreSession(): Promise<RuoyiSessionResult>;
  login(input: RuoyiLoginInput): Promise<RuoyiLoginResult>;
  logout(): Promise<void>;
  hasSession(): Promise<boolean>;
  refreshGatewayConfig(): Promise<RuoyiGatewayConfigSnapshot>;
}

export const IRuoyiAuthService = createServiceDescriptor<IRuoyiAuthService>(
  ServiceChannels.RuoyiAuth,
);
