// Tira a foto de fundo da tela de início dentro do próprio jogo e grava public/inicio.png.
// Precisa do Playwright e do jogo aberto com "npm run dev". Uso: node scripts/foto.mjs http://localhost:5173
// Depois, converta para public/inicio.webp, que é o arquivo que o jogo usa.
import { createRequire } from "node:module";
const { chromium } = createRequire(import.meta.url)("playwright");

const browser = await chromium.launch({ args: ["--use-gl=swiftshader", "--enable-unsafe-swiftshader"] });
const page = await browser.newPage({ viewport: { width: 2400, height: 1350 } });
await page.goto(`${process.argv[2] ?? "http://localhost:5173"}/#facil`, { waitUntil: "commit" });
await page.waitForFunction(() => window.highway);
await page.addStyleTag({ content: "body > :not(#palco) { display: none !important; }" });
const report = await page.evaluate(() => {
  // A foto é um instante só: o jogo para de se desenhar sozinho.
  window.requestAnimationFrame = () => 0;
  const { net, game, view } = window.highway;
  const out = [];
  const road = (x, z, X, Z, cls, level = 0) => {
    const from = net.snap({ x, z });
    const plan = net.plan(from, net.snap({ x: X, z: Z }, from), cls, level);
    if (!net.build(plan)) out.push(`não construiu ${cls}: ${plan.why}`);
  };
  road(-136, -50, 0, -46, "rodovia");
  road(0, -46, 136, -62, "rodovia");
  road(-30, 92, -32, -106, "avenida");
  road(104, -58, -30, 76, "rua-unica", 1);
  road(-30, 70, -110, -49, "rua-unica");
  for (const n of net.nodes.values()) if (net.isJunction(n)) net.preset(n, "preferencia");
  game.day = net.level.days[2];
  game.start();
  for (let i = 0; i < 30 * 75; i++) game.step(1 / 30);
  view.refresh();

  // Um primeiro quadro acende o sol do dia; dali em diante a foto escolhe a própria luz, sem chuva.
  Object.defineProperty(game, "wet", { get: () => 0 });
  view.render(performance.now());
  view.weather.update = () => {};
  // Luz de fim de tarde.
  const Color = view.scene.background.constructor;
  const Texture = view.signs.pare.constructor;
  const sky = document.createElement("canvas");
  [sky.width, sky.height] = [16, 512];
  const pen = sky.getContext("2d");
  const fade = pen.createLinearGradient(0, 0, 0, 512);
  for (const [at, tone] of [[0, "#4f86b0"], [0.2, "#8fb4c0"], [0.36, "#f0cfa0"], [0.46, "#f9b978"], [1, "#f9b978"]]) fade.addColorStop(at, tone);
  pen.fillStyle = fade;
  pen.fillRect(0, 0, 16, 512);
  view.scene.background = new Texture(sky);
  view.scene.background.colorSpace = "srgb";
  // A foto olha o horizonte: sem as nuvens da beira do mapa.
  view.scene.fog = null;
  view.clouds.visible = false;
  view.sun.color = new Color("#ffcc90");
  view.sun.intensity *= 1.3;
  view.sun.position.set(-330, 170, -60);
  view.scene.traverse((o) => {
    if (!o.isHemisphereLight) return;
    o.intensity = 1.25;
    o.color = new Color("#cfe0f2");
    o.groundColor = new Color("#b08a58");
  });

  view.controls.minDistance = 5;
  view.controls.maxPolarAngle = 1.5;
  view.camera.clearViewOffset();
  Object.assign(view.camera, { near: 2, fov: 46 });
  view.camera.position.set(-100, 30, -118);
  view.controls.target.set(42, 2, 60);
  view.camera.updateProjectionMatrix();
  for (let k = 0; k < 2; k++) view.render(performance.now());
  return out;
});
for (const line of report) console.log(line);
await page.screenshot({ path: "public/inicio.png" });
await browser.close();
