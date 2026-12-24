import fs from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { chromium } from "playwright-core";

const [
  source,
  output,
  widthText,
  heightText,
  mode = "logo",
  scaleText = "0.78",
  xText = "0",
  yText = "0",
  markWidthText,
  markHeightText,
] = process.argv.slice(2);
const width = Number(widthText);
const height = Number(heightText);
const scale = Number(scaleText);
const x = Number(xText);
const y = Number(yText);
const markWidth = Number(markWidthText ?? width);
const markHeight = Number(markHeightText ?? height);
if (
  !["logo", "box", "installer"].includes(mode) ||
  !source ||
  !output ||
  !width ||
  !height ||
  !Number.isFinite(scale) ||
  scale <= 0 ||
  scale > 1
) {
  throw new Error(
    "usage: render-yz-icon.mjs <svg|png> <output.png> <width> <height> [logo|box] [scale] [x] [y] [markWidth] [markHeight]",
  );
}
const browser = await chromium.launch({
  headless: true,
  executablePath: "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
  args: ["--no-sandbox"],
});
try {
  const page = await browser.newPage();
  const sourceText =
    mode === "logo" || mode === "installer"
      ? fs.readFileSync(resolve(source), "utf8")
      : fs.readFileSync(resolve(source)).toString("base64");
  const png = await page.evaluate(
    async ({ sourceText, mode, width, height, scale, x, y, markWidth, markHeight }) => {
      const svgText = mode === "logo" || mode === "installer" ? sourceText : null;
      const sourceImage = new Image();
      sourceImage.src = svgText
        ? `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svgText)}`
        : `data:image/png;base64,${sourceText}`;
      await sourceImage.decode();
      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;
      const context = canvas.getContext("2d");
      if (!context) throw new Error("2D canvas unavailable");
      if (mode === "box") context.drawImage(sourceImage, 0, 0, width, height);
      const drawWidth = mode === "box" ? markWidth * scale : width * scale;
      const drawHeight = mode === "box" ? markHeight * scale : height * scale;
      const drawX = mode === "box" ? x + (markWidth - drawWidth) / 2 : (width - drawWidth) / 2;
      const drawY = mode === "box" ? y + (markHeight - drawHeight) / 2 : (height - drawHeight) / 2;
      context.drawImage(sourceImage, drawX, drawY, drawWidth, drawHeight);
      const blob = await new Promise((resolve, reject) =>
        canvas.toBlob(
          (value) => (value ? resolve(value) : reject(new Error("PNG encode failed"))),
          "image/png",
        ),
      );
      return [...new Uint8Array(await blob.arrayBuffer())];
    },
    { sourceText, mode, width, height, scale, x, y, markWidth, markHeight },
  );
  fs.writeFileSync(resolve(output), Buffer.from(png));
} finally {
  await browser.close();
}
