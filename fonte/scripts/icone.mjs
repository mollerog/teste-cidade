// Desenha o ícone do jogo (scripts/icone-cena.js) e grava public/favicon.png.
// Precisa do Playwright. Uso: node scripts/icone.mjs [pasta para as imagens grandes]
import { writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { build } from "vite";
const { chromium } = createRequire(import.meta.url)("playwright");

const out = await build({
  configFile: false,
  logLevel: "warn",
  build: { write: false, lib: { entry: "scripts/icone-cena.js", formats: ["iife"], name: "icone", fileName: "icone" } },
});
const code = (Array.isArray(out) ? out[0] : out).output[0].code;

const browser = await chromium.launch({ args: ["--use-gl=swiftshader", "--enable-unsafe-swiftshader"] });
const page = await browser.newPage({ viewport: { width: 1024, height: 1024 } });
page.on("pageerror", (e) => console.error(e.message));
await page.setContent("<body></body>");
await page.addScriptTag({ content: code });
await page.waitForFunction(() => window.pronto);
const sizes = await page.evaluate(() => {
  const from = document.querySelector("canvas");
  // Reduz pela metade a cada passo, para o ícone pequeno não serrilhar.
  const shrink = (size) => {
    let img = from;
    do {
      const next = Math.max(size, img.width / 2);
      const c = document.createElement("canvas");
      c.width = c.height = next;
      const p = c.getContext("2d");
      p.imageSmoothingQuality = "high";
      p.drawImage(img, 0, 0, next, next);
      img = c;
    } while (img.width > size);
    return img.toDataURL("image/png").split(",")[1];
  };
  return { 1024: from.toDataURL().split(",")[1], 192: shrink(192) };
});
writeFileSync("public/favicon.png", Buffer.from(sizes[192], "base64"));
if (process.argv[2]) writeFileSync(`${process.argv[2]}/icone-1024.png`, Buffer.from(sizes[1024], "base64"));
await browser.close();
