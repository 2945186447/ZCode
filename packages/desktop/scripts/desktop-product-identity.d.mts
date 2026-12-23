export function resolveDesktopProductFlavor(): "production";
export function resolveDesktopProductIdentity(): Readonly<{
  flavor: "production";
  appId: "com.yzcode.desktop";
  productName: "YZCode";
  linuxExecutableName: "yzcode";
  linuxPackageName: "yzcode";
  cuaHelperInstallVariant: null;
}>;
export function resolveDesktopArtifactSuffix(env?: Record<string, string | undefined>): string;
export function resolveWindowsAppUserModelId(): "com.yzcode.desktop";
