// Desenha os dois bancos de nuvens da passagem entre a tela de início e o mapa e grava
// public/nuvem-esq.webp e public/nuvem-dir.webp, no tom das nuvens da beira do mapa.
// Precisa do Playwright. Uso: node scripts/nuvem.mjs
import { writeFileSync } from "node:fs";
import { createRequire } from "node:module";
const { chromium } = createRequire(import.meta.url)("playwright");

const browser = await chromium.launch();
const page = await browser.newPage();
for (const [side, seed] of [["esq", 7], ["dir", 23]]) {
  const url = await page.evaluate(([side, seed]) => {
    const W = 900;
    const H = 1200;
    let state = seed;
    const random = () => (state = (state * 48271) % 2147483647) / 2147483647;
    const canvas = document.createElement("canvas");
    [canvas.width, canvas.height] = [W, H];
    const pen = canvas.getContext("2d");
    // Desenha com a beira para a direita; o banco da direita é virado.
    if (side === "dir") pen.setTransform(-1, 0, 0, 1, W, 0);
    /** Um gomo: claro em cima, um pouco mais escuro embaixo e com a borda macia. */
    const puff = (x, y, r) => {
      const g = pen.createRadialGradient(x - r * 0.2, y - r * 0.35, r * 0.1, x, y, r);
      g.addColorStop(0, "rgba(247, 248, 246, 0.9)");
      g.addColorStop(0.6, "rgba(237, 239, 236, 0.85)");
      g.addColorStop(0.85, "rgba(222, 226, 225, 0.8)");
      g.addColorStop(1, "rgba(220, 225, 225, 0)");
      pen.fillStyle = g;
      pen.beginPath();
      pen.arc(x, y, r, 0, Math.PI * 2);
      pen.fill();
    };
    pen.fillStyle = "#e9ebe8";
    pen.fillRect(0, 0, W - 250, H);
    // Da beira para dentro: cada fileira cobre um pouco a anterior, como um cúmulo.
    for (const [x, jitter, min, max, step] of [[735, 70, 55, 110, 95], [630, 60, 90, 150, 130], [500, 90, 110, 180, 170], [310, 120, 130, 210, 220], [90, 120, 150, 230, 250]]) {
      for (let y = -40; y < H + 80; y += step * (0.7 + 0.6 * random())) {
        const r = min + (max - min) * random();
        puff(x + jitter * (random() - 0.5), y, r);
        if (random() < 0.6) puff(x + r * 0.55, y + r * (random() - 0.5), r * 0.5);
      }
    }
    // Desfia os gomos com o mesmo tipo de ruído das nuvens do mapa: sem isto parecem bolhas.
    const fract = (v) => v - Math.floor(v);
    const hash = (x, y) => {
      let a = fract(x * 123.34);
      let b = fract(y * 456.21);
      const d = a * (a + 45.32) + b * (b + 45.32);
      a += d;
      b += d;
      return fract(a * b);
    };
    const noise = (x, y) => {
      const i = Math.floor(x);
      const j = Math.floor(y);
      let u = x - i;
      let v = y - j;
      u = u * u * (3 - 2 * u);
      v = v * v * (3 - 2 * v);
      const top = hash(i, j) + (hash(i + 1, j) - hash(i, j)) * u;
      const low = hash(i, j + 1) + (hash(i + 1, j + 1) - hash(i, j + 1)) * u;
      return top + (low - top) * v;
    };
    const puffs = (x, y) => noise(x, y) * 0.55 + noise(x * 2.3 + 17, y * 2.3 + 17) * 0.29 + noise(x * 5.1 + 41, y * 5.1 + 41) * 0.16;
    const from = pen.getImageData(0, 0, W, H).data;
    const to = pen.createImageData(W, H);
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const px = Math.max(0, Math.min(W - 1, Math.round(x + (puffs(x / 70 + seed, y / 70) - 0.5) * 95)));
        const py = Math.max(0, Math.min(H - 1, Math.round(y + (puffs(x / 70 + 31, y / 70 + seed) - 0.5) * 95)));
        const at = (y * W + x) * 4;
        const src = (py * W + px) * 4;
        const shade = Math.max(0, puffs(x / 190 + seed, y / 190) - 0.5) * 0.16;
        for (let c = 0; c < 3; c++) to.data[at + c] = from[src + c] * (1 - shade);
        to.data[at + 3] = from[src + 3];
      }
    }
    pen.putImageData(to, 0, 0);
    const soft = document.createElement("canvas");
    [soft.width, soft.height] = [W, H];
    const ink = soft.getContext("2d");
    ink.filter = "blur(3px)";
    ink.drawImage(canvas, 0, 0);
    // O desfoque rói a beira de fora: refaz o miolo cheio ali.
    ink.filter = "none";
    ink.globalCompositeOperation = "destination-over";
    ink.fillStyle = "#e9ebe8";
    ink.fillRect(side === "dir" ? 250 : 0, 0, W - 250, H);
    return soft.toDataURL("image/webp", 0.82);
  }, [side, seed]);
  writeFileSync(`public/nuvem-${side}.webp`, Buffer.from(url.split(",")[1], "base64"));
}
await browser.close();
