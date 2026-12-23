const desktopProductIdentity = Object.freeze({
  flavor: "production",
  appId: "com.yzcode.desktop",
  productName: "YZCode",
  linuxExecutableName: "yzcode",
  linuxPackageName: "yzcode",
  cuaHelperInstallVariant: null,
});

export function resolveDesktopProductFlavor() {
  return desktopProductIdentity.flavor;
}

export function resolveDesktopProductIdentity() {
  return desktopProductIdentity;
}

export function resolveDesktopArtifactSuffix(env = process.env) {
  return env.ZCODE_ENV?.trim().toLowerCase() === "production" ? "" : "_TEST";
}

export function resolveWindowsAppUserModelId() {
  return desktopProductIdentity.appId;
}
