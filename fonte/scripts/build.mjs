// Gera ../index.html num arquivo só, que abre até com dois cliques, sem servidor.
import { execSync } from "node:child_process";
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

// A versão é o número da publicação. A primeira foi o commit abaixo, e cada entrada
// na main depois dele (um pull request juntado) conta mais uma. Quem ainda está num
// ramo, com mudanças em fonte/, está gerando a próxima.
const PRIMEIRA = "0a08a98";
function versao() {
  const git = (cmd) => execSync(`git ${cmd}`, { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();
  try {
    if (git("rev-parse --is-shallow-repository") === "true") throw new Error("histórico incompleto");
    const publicadas = 1 + Number(git(`rev-list --first-parent --count ${PRIMEIRA}..origin/main`));
    const nova = git("diff --name-only origin/main -- .") || git("ls-files --others --exclude-standard .");
    return `Versão ${publicadas + (nova ? 1 : 0)}`;
  } catch {
    // Sem o histórico do git (fonte baixada em zip): mantém a do index.html que já existe.
    const antes = readFileSync("../index.html", "utf8").match(/<small id="inicio-versao">(Versão \d+)</)?.[1];
    console.warn(`Sem o histórico do git: ${antes ?? "sem número de versão"}.`);
    return antes ?? "";
  }
}

const html = readFileSync("index.html", "utf8")
  .replace("<!--versao-->", versao)
  .replace('href="/favicon.svg"', () => `href="data:image/svg+xml;base64,${icon}"`)
  .replace('src="/inicio.webp"', () => `src="data:image/webp;base64,${photo}"`)
  .replace("<!--estilo-->", () => `<style>${css}</style>`)
  .replace('<script type="module" src="/src/highway/main.ts"></script>', () => `<!-- Inclui Three.js:\n${license}\n--><script>${js}</script>`);
writeFileSync("../index.html", html);
console.log(`index.html: ${Math.round(html.length / 1024)} KB`);
