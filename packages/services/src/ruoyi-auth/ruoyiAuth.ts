import { ServiceChannels } from "@zcode/shared";
import { createServiceDescriptor } from "../descriptors.js";

export interface RuoyiLoginInput {
  username: string;
  password: string;
}

export interface RuoyiLoginResult {
  ok: boolean;
  message?: string;
}

export interface IRuoyiAuthService {
  login(input: RuoyiLoginInput): Promise<RuoyiLoginResult>;
  logout(): Promise<void>;
  hasSession(): Promise<boolean>;
}

export const IRuoyiAuthService = createServiceDescriptor<IRuoyiAuthService>(
  ServiceChannels.RuoyiAuth,
);
