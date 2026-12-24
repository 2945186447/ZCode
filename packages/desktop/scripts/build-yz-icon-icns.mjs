import fs from "node:fs";
import { resolve } from "node:path";
import { Icns, IcnsImage } from "@fiahfy/icns";

const root = resolve(process.argv[2] ?? "packages/desktop/build");
function buildIcon(entries, output) {
  const icon = new Icns();
  for (const [name, type] of entries) {
    icon.append(IcnsImage.fromPNG(fs.readFileSync(resolve(root, name)), type));
  }
  fs.writeFileSync(resolve(root, output), icon.data);
}

buildIcon(
  [
    ["yz-16.png", "icp4"],
    ["yz-32.png", "icp5"],
    ["yz-64.png", "icp6"],
    ["yz-128.png", "ic07"],
    ["yz-256.png", "ic08"],
    ["yz-512.png", "ic09"],
    ["yz-1024.png", "ic10"],
  ],
  "yz-icon.icns",
);
buildIcon([["icon_installer.png", "ic10"]], "yz-installer.icns");
