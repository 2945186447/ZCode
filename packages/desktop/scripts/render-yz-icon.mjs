import fs from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium } from 'playwright-core';

const [source, output, widthText, heightText, scaleText = '0.78'] = process.argv.slice(2);
const width = Number(widthText);
const height = Number(heightText);
const scale = Number(scaleText);
if (!source || !output || !width || !height || !Number.isFinite(scale) || scale <= 0 || scale > 1) {
  throw new Error('usage: render-yz-icon.mjs <svg> <png> <width> <height> [scale]');
}
const browser = await chromium.launch({
  headless: true,
  executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  args: ['--no-sandbox'],
});
try {
  const page = await browser.newPage();
  const sourceText = fs.readFileSync(resolve(source), 'utf8');
  const png = await page.evaluate(async ({ sourceText, width, height, scale }) => {
    const image = new Image();
    image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(sourceText)}`;
    await image.decode();
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext('2d');
    if (!context) throw new Error('2D canvas unavailable');
    const factor = scale;
    const drawWidth = width * factor;
    const drawHeight = height * factor;
    context.drawImage(image, (width - drawWidth) / 2, (height - drawHeight) / 2, drawWidth, drawHeight);
    const blob = await new Promise((resolve, reject) =>
      canvas.toBlob((value) => value ? resolve(value) : reject(new Error('PNG encode failed')), 'image/png'),
    );
    return [...new Uint8Array(await blob.arrayBuffer())];
  }, { sourceText, width, height, scale });
  fs.writeFileSync(resolve(output), Buffer.from(png));
} finally {
  await browser.close();
}
