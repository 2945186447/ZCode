import fs from "node:fs";
import { resolve } from "node:path";
import { PNG } from "pngjs";

const root = resolve(process.argv[2] ?? "packages/desktop/build");
const sizes = [16, 24, 32, 48, 64, 128, 256];
const frames = sizes.map((size) => ({
  size,
  data: fs.readFileSync(resolve(root, `yz-${size}.png`)),
}));
const header = Buffer.alloc(6);
header.writeUInt16LE(0, 0);
header.writeUInt16LE(1, 2);
header.writeUInt16LE(frames.length, 4);
let offset = header.length + frames.length * 16;
const entries = [];
for (const frame of frames) {
  const png = PNG.sync.read(frame.data);
  if (png.width !== frame.size || png.height !== frame.size) {
    throw new Error(`Unexpected dimensions for ${frame.size}px icon`);
  }
  const entry = Buffer.alloc(16);
  entry.writeUInt8(frame.size === 256 ? 0 : frame.size, 0);
  entry.writeUInt8(frame.size === 256 ? 0 : frame.size, 1);
  entry.writeUInt8(0, 2);
  entry.writeUInt8(0, 3);
  entry.writeUInt16LE(1, 4);
  entry.writeUInt16LE(32, 6);
  entry.writeUInt32LE(frame.data.length, 8);
  entry.writeUInt32LE(offset, 12);
  entries.push(entry);
  offset += frame.data.length;
}
fs.writeFileSync(
  resolve(root, "yz-icon.ico"),
  Buffer.concat([header, ...entries, ...frames.map((frame) => frame.data)]),
);
