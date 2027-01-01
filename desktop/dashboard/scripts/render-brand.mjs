// Regenerate the native and web icons from the same two vector masters.
// Run from desktop/dashboard after installing Playwright Chromium.
// Use PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH for a locally installed Chromium.
import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const dashboard = fileURLToPath(new URL("..", import.meta.url));
const web = resolve(dashboard, "public");
const win = resolve(dashboard, "../TokenTrackerWin/assets");
const mac = resolve(dashboard, "../TokenTrackerBar/TokenTrackerBar");
const linux = resolve(dashboard, "../TokenTrackerLinux/src-tauri/icons");
const source = name => readFileSync(resolve(web, name + ".svg"), "utf8");
const symbol = source("brand-tray");
const color = source("brand-mark");
writeFileSync(resolve(web, "brand-on-dark.svg"), symbol.replace(/fill="#[0-9a-f]{6}"/i, 'fill="#ffffff"'));
const browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH || undefined });

function packIco(images) {
  const directory = Buffer.alloc(6 + 16 * images.length);
  directory.writeUInt16LE(1, 2);
  directory.writeUInt16LE(images.length, 4);
  let offset = directory.length;
  for (const [i, { px, png }] of images.entries()) {
    const entry = 6 + 16 * i;
    directory[entry] = directory[entry + 1] = px === 256 ? 0 : px;
    directory.writeUInt16LE(1, entry + 4);
    directory.writeUInt16LE(32, entry + 6);
    directory.writeUInt32LE(png.length, entry + 8);
    directory.writeUInt32LE(offset, entry + 12);
    offset += png.length;
  }
  return Buffer.concat([directory, ...images.map(image => image.png)]);
}

function icnsChunk(tag, body) {
  const head = Buffer.alloc(8);
  head.write(tag);
  head.writeUInt32BE(body.length + 8, 4);
  return Buffer.concat([head, body]);
}

try {
  const page = await browser.newPage();
  async function render(svg, sizes, inset = 0) {
    const images = [];
    const data = "data:image/svg+xml;base64," + Buffer.from(svg).toString("base64");
    for (const px of sizes) {
      const png = await page.evaluate(async ({ data, px, inset }) => {
        const canvas = document.createElement("canvas");
        canvas.width = canvas.height = px;
        const image = new Image();
        image.src = data;
        await image.decode();
        const pad = Math.round(px * inset);
        canvas.getContext("2d").drawImage(image, pad, pad, px - 2 * pad, px - 2 * pad);
        return canvas.toDataURL("image/png").split(",")[1];
      }, { data, px, inset });
      images.push({ px, png: Buffer.from(png, "base64") });
    }
    return images;
  }

  // Inno Setup artwork is opaque and uses its native wizard aspect ratios.
  async function wizard(w, h, small) {
    const png = await page.evaluate(async ({ w, h, small, mark }) => {
      const canvas = document.createElement("canvas");
      canvas.width = w * 3;
      canvas.height = h * 3;
      const ctx = canvas.getContext("2d");
      ctx.scale(3, 3);
      const fill = ctx.createLinearGradient(0, 0, w, h);
      fill.addColorStop(0, "#fff8ec");
      fill.addColorStop(1, "#ffcf9a");
      ctx.fillStyle = small ? "#ffffff" : fill;
      ctx.fillRect(0, 0, w, h);
      if (!small) {
        for (const [y, color] of [[248, "#ffc37c"], [273, "#fa8443"], [302, "#ad3f25"]]) {
          ctx.fillStyle = color;
          ctx.beginPath();
          ctx.moveTo(0, y);
          ctx.bezierCurveTo(72, y - 9, 109, y - 78, w, y - 84);
          ctx.lineTo(w, h); ctx.lineTo(0, h); ctx.closePath(); ctx.fill();
        }
        ctx.fillStyle = "#431f14";
        ctx.font = 'bold 22px "Segoe UI", sans-serif';
        ctx.textAlign = "center";
        ctx.fillText("DuneTally", w / 2, 137);
      }
      const icon = new Image();
      icon.src = mark;
      await icon.decode();
      const size = small ? 43 : 74;
      ctx.drawImage(icon, (w - size) / 2, small ? (h - size) / 2 : 33, size, size);
      return canvas.toDataURL().split(",")[1];
    }, { w, h, small, mark: "data:image/svg+xml;base64," + Buffer.from(color).toString("base64") });
    writeFileSync(resolve(win, "../installer/wizard-community" + (small ? "-small" : "") + ".png"), Buffer.from(png, "base64"));
  }
  await wizard(164, 314, false);
  await wizard(55, 58, true);

  const sizes = [16, 20, 24, 32, 40, 48, 64, 96, 128, 180, 192, 256, 512];
  const icons = await render(color, sizes);
  const at = px => icons.find(image => image.px === px).png;
  const save = (directory, name, buffer) => writeFileSync(resolve(directory, name), buffer);
  for (const [name, px] of Object.entries({
    "app-icon": 256, "apple-touch-icon": 180, "favicon-16": 16, "favicon-32": 32,
    "icon-192": 192, "icon-512": 512,
  })) save(web, name + ".png", at(px));
  save(web, "favicon.ico", packIco(icons.filter(({ px }) => [16, 32, 48].includes(px))));
  save(linux, "icon.png", at(512));
  save(win, "trayicon.ico", packIco(icons.filter(({ px }) => px <= 256 && px !== 180)));
  for (const [taskbar, fill] of [["Light", "#211c1b"], ["Dark", "#fffaf5"]]) {
    const glyph = symbol.replace("#201610", fill);
    const frames = await render(glyph, [16, 20, 24, 32, 40, 48, 64, 128, 256]);
    save(win, "tray-mascot-on" + taskbar + ".ico", packIco(frames));
    const bars = source("brand-bars").replace("#201610", fill);
    save(win, "tray-bars-on" + taskbar + ".ico", packIco(await render(bars, [16, 20, 24, 32, 40, 48, 64])));

  }
  save(win, "tray-spark.ico", packIco(await render(source("brand-spark"), [16, 20, 24, 32, 40, 48, 64])));
  const types = ["icp4", "icp5", "icp6", "ic07", "ic08", "ic09", "ic10"];
  const apple = await render(color, [16, 32, 64, 128, 256, 512, 1024], 0.094);
  const chunks = apple.map(({ png }, i) => icnsChunk(types[i], png));
  save(mac, "AppIcon.icns", icnsChunk("icns", Buffer.concat(chunks)));
  console.log("DuneTally icons generated for Windows, macOS, Linux and the dashboard.");
} finally {
  await browser.close();
}
