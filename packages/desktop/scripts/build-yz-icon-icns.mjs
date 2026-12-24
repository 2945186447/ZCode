import fs from 'node:fs';
import { resolve } from 'node:path';
import { Icns, IcnsImage } from '@fiahfy/icns';

const root = resolve(process.argv[2] ?? 'packages/desktop/build');
const icon = new Icns();
for (const [name, type] of [
  ['yz-16.png', 'icp4'],
  ['yz-32.png', 'icp5'],
  ['yz-48.png', 'icp6'],
  ['yz-128.png', 'ic07'],
  ['yz-256.png', 'ic08'],
  ['yz-512.png', 'ic09'],
  ['yz-1024.png', 'ic10'],
]) {
  icon.append(IcnsImage.fromPNG(fs.readFileSync(resolve(root, name)), type));
}
fs.writeFileSync(resolve(root, 'yz-icon.icns'), icon.data);
