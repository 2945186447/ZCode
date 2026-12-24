import fs from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium } from 'playwright-core';

const [source, markSource, output, widthText, heightText, xText, yText, markWidthText, markHeightText] = process.argv.slice(2);
const width = Number(widthText);
const height = Number(heightText);
const x = Number(xText);
const y = Number(yText);
const markWidth = Number(markWidthText);
const markHeight = Number(markHeightText);
if (![source, markSource, output].every(Boolean) || [width, height, markWidth, markHeight].some((n) => !n) || !Number.isFinite(x) || !Number.isFinite(y)) {
  throw new Error('usage: replace-installer-mark.mjs <box.png> <yz.png> <out.png> <width> <height> <x> <y> <markWidth> <markHeight>');
}
const browser = await chromium.launch({
  headless: true,
  executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  args: ['--no-sandbox'],
});
try {
  const page = await browser.newPage();
  const box = fs.readFileSync(resolve(source)).toString('base64');
  const mark = fs.readFileSync(resolve(markSource)).toString('base64');
  const bytes = await page.evaluate(async ({ box, mark, width, height, x, y, markWidth, markHeight }) => {
    const image = async (value) => {
      const item = new Image();
      item.src = `data:image/png;base64,${value}`;
      await item.decode();
      return item;
    };
    const [background, logo] = await Promise.all([image(box), image(mark)]);
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext('2d');
    if (!context) throw new Error('2D canvas unavailable');
    context.drawImage(background, 0, 0, width, height);
    context.drawImage(logo, x, y, markWidth, markHeight);
    const blob = await new Promise((resolve, reject) => canvas.toBlob((value) => value ? resolve(value) : reject(new Error('PNG encode failed')), 'image/png'));
    return [...new Uint8Array(await blob.arrayBuffer())];
  }, { box, mark, width, height, x, y, markWidth, markHeight });
  fs.writeFileSync(resolve(output), Buffer.from(bytes));
} finally {
  await browser.close();
}
