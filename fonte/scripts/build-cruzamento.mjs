// Gera ../cruzamento.html num arquivo só, que abre até com dois cliques, sem servidor.
import { readFileSync, writeFileSync } from "node:fs";
import { build } from "vite";

const out = await build({
  configFile: false,
  logLevel: "warn",
  build: {
    write: false,
    target: "es2022",
    lib: { entry: "src/cruzamento/main.ts", formats: ["iife"], name: "cruzamento", fileName: "cruzamento" },
  },
});
const files = (Array.isArray(out) ? out[0] : out).output;
const js = files.find((f) => f.type === "chunk").code.replaceAll("</script", "<\\/script");
const css = String(files.find((f) => f.fileName.endsWith(".css")).source);
const license = readFileSync("node_modules/three/LICENSE", "utf8").trim();
const icon = readFileSync("public/favicon.svg").toString("base64");
const html = readFileSync("cruzamento.html", "utf8")
  .replace('href="/favicon.svg"', () => `href="data:image/svg+xml;base64,${icon}"`)
  .replace("<!--estilo-->", () => `<style>${css}</style>`)
  .replace('<script type="module" src="/src/cruzamento/main.ts"></script>', () => `<!-- Inclui Three.js:\n${license}\n--><script>${js}</script>`);
writeFileSync("../cruzamento.html", html);
console.log(`cruzamento.html: ${Math.round(html.length / 1024)} KB`);
