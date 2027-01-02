// Gera ../index.html num arquivo só, que abre até com dois cliques, sem servidor.
import { readFileSync, writeFileSync } from "node:fs";
import { build } from "vite";

const out = await build({
  configFile: false,
  logLevel: "warn",
  build: {
    write: false,
    target: "es2022",
    lib: { entry: "src/highway/main.ts", formats: ["iife"], name: "highway", fileName: "highway" },
  },
});
const files = (Array.isArray(out) ? out[0] : out).output;
const js = files.find((f) => f.type === "chunk").code.replaceAll("</script", "<\\/script");
const css = String(files.find((f) => f.fileName.endsWith(".css")).source);
const license = readFileSync("node_modules/three/LICENSE", "utf8").trim();
const icon = readFileSync("public/favicon.svg").toString("base64");
const photo = readFileSync("public/inicio.webp").toString("base64");
const cloud = (side) => readFileSync(`public/nuvem-${side}.webp`).toString("base64");
const html = readFileSync("index.html", "utf8")
  .replace('href="/favicon.svg"', () => `href="data:image/svg+xml;base64,${icon}"`)
  .replace('src="/inicio.webp"', () => `src="data:image/webp;base64,${photo}"`)
  .replace(/src="\/nuvem-(esq|dir)\.webp"/g, (_, side) => `src="data:image/webp;base64,${cloud(side)}"`)
  .replace("<!--estilo-->", () => `<style>${css}</style>`)
  .replace('<script type="module" src="/src/highway/main.ts"></script>', () => `<!-- Inclui Three.js:\n${license}\n--><script>${js}</script>`);
writeFileSync("../index.html", html);
console.log(`index.html: ${Math.round(html.length / 1024)} KB`);
