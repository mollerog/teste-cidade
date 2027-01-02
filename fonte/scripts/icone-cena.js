// O ícone do jogo: uma placa verde de estrada com um "H" em relevo, duas pistas e um viaduto.
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";

const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
renderer.setSize(1024, 1024);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.toneMapping = THREE.NeutralToneMapping;
renderer.toneMappingExposure = 1.0;
document.body.style.margin = "0";
document.body.append(renderer.domElement);

const scene = new THREE.Scene();
scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture;
scene.environmentIntensity = 0.22;

let seed = 7;
const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

// Grão sorteado sobre uma cor: asfalto, película da placa e concreto.
function grain(base, spread, n, size, repeat) {
  const c = document.createElement("canvas");
  c.width = c.height = 512;
  const p = c.getContext("2d");
  p.fillStyle = base;
  p.fillRect(0, 0, 512, 512);
  for (let i = 0; i < n; i++) {
    const light = rand() > 0.5 ? 255 : 0;
    p.fillStyle = `rgba(${light},${light},${light},${rand() * spread})`;
    p.fillRect(rand() * 512, rand() * 512, size, size);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(...repeat);
  t.anisotropy = 8;
  return t;
}
const mat = (o) => new THREE.MeshStandardMaterial(o);
const green = mat({ map: grain("#0a7048", 0.16, 40000, 2, [0.22, 0.22]), roughness: 0.55, metalness: 0.05 });
const white = mat({ color: "#f4f6f3", roughness: 0.4 });
const asphalt = mat({ map: grain("#30373c", 0.22, 60000, 2, [1, 3]), roughness: 0.92 });
const deck = mat({ map: grain("#353c42", 0.22, 60000, 2, [3, 1]), roughness: 0.9 });
const yellow = mat({ color: "#f5a800", roughness: 0.55 });
const concrete = mat({ map: grain("#b9b8b0", 0.14, 20000, 3, [2, 1]), roughness: 0.85 });
const steel = mat({ color: "#c9d0d4", metalness: 0.85, roughness: 0.3 });
const glass = mat({ color: "#1c2b38", metalness: 0.6, roughness: 0.12 });
const tyre = mat({ color: "#121416", roughness: 0.8 });

function put(geo, material, x, y, z, parent = scene) {
  const m = new THREE.Mesh(geo, material);
  m.position.set(x, y, z);
  m.castShadow = m.receiveShadow = true;
  parent.add(m);
  return m;
}
const box = (w, h, d, r = 0.04) => new RoundedBoxGeometry(w, h, d, 3, Math.min(r, w / 2.01, h / 2.01, d / 2.01));

function plate(size, radius, depth, bevel) {
  const h = size / 2 - bevel, s = new THREE.Shape();
  s.moveTo(-h + radius, -h);
  s.lineTo(h - radius, -h);
  s.absarc(h - radius, -h + radius, radius, -Math.PI / 2, 0);
  s.absarc(h - radius, h - radius, radius, 0, Math.PI / 2);
  s.absarc(-h + radius, h - radius, radius, Math.PI / 2, Math.PI);
  s.absarc(-h + radius, -h + radius, radius, Math.PI, Math.PI * 1.5);
  return s;
}
const slab = (shape, depth, bevel) => new THREE.ExtrudeGeometry(shape, { depth, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 6, curveSegments: 32 });

// A placa: chapa de metal, face verde e o friso branco.
put(slab(plate(10, 2.1, 0.5, 0.14), 0.5, 0.14), steel, 0, 0, -0.75);
put(slab(plate(9.78, 2.05, 0.1, 0.06), 0.1, 0.06), green, 0, 0, -0.13);
const rim = plate(9.1, 1.75, 0, 0);
rim.holes.push(new THREE.Path(plate(8.66, 1.55, 0, 0).getPoints(32)));
put(slab(rim, 0.06, 0.03), white, 0, 0, 0.03);

// Uma pista ao longo de uma curva: asfalto, bordas brancas, faixa amarela e, no viaduto, as muretas.
function road(points, material, z, bridge) {
  const curve = new THREE.CatmullRomCurve3(points.map(([x, y]) => new THREE.Vector3(x, y, 0)));
  const ribbon = (offset, width, height, m, at, from = 0, to = 1) => {
    const pos = [], uv = [], index = [], n = 80;
    for (let i = 0; i <= n; i++) {
      const t = from + ((to - from) * i) / n, p = curve.getPointAt(t), d = curve.getTangentAt(t);
      const side = new THREE.Vector3(-d.y, d.x, 0);
      for (const [e, dz] of [[-1, 0], [-1, height], [1, height], [1, 0]]) {
        const q = p.clone().addScaledVector(side, offset + (e * width) / 2);
        pos.push(q.x, q.y, at + dz);
        uv.push((e + 1) / 2, t);
      }
    }
    for (let i = 0; i < n; i++)
      for (let k = 0; k < 3; k++) {
        const a = i * 4 + k, b = a + 4;
        index.push(a, b, a + 1, a + 1, b, b + 1);
      }
    index.push(0, 1, 2, 0, 2, 3);
    const e = n * 4;
    index.push(e, e + 2, e + 1, e, e + 3, e + 2);
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(index);
    const flat = g.toNonIndexed();
    flat.computeVertexNormals();
    const mm = m.clone();
    mm.side = THREE.DoubleSide;
    put(flat, mm, 0, 0, 0);
  };
  const thick = bridge ? 0.34 : 0.14;
  if (bridge) ribbon(0, 2.06, thick - 0.02, concrete, z);
  ribbon(0, 1.78, thick, material, z);
  for (const s of [-1, 1]) ribbon(s * 0.77, 0.1, 0.02, white, z + thick);
  for (let i = 0; i < 6; i++) ribbon(0, 0.14, 0.025, yellow, z + thick, i / 6 + 0.035, i / 6 + 0.125);
  if (bridge)
    for (const s of [-1, 1]) {
      ribbon(s * 0.98, 0.14, 0.24, concrete, z + thick - 0.02);
      ribbon(s * 0.98, 0.07, 0.05, steel, z + thick + 0.24);
    }
}
for (const x of [-2.05, 2.05]) road([[x, -3.45], [x, 0], [x, 3.45]], asphalt, 0.06, false);
road([[-2.5, -0.35], [-1.1, -0.3], [1.1, 0.3], [2.5, 0.35]], deck, 0.85, true);
for (const x of [-2.05, 2.05]) for (const y of [-0.75, 0.75]) put(box(0.34, 0.24, 0.8), concrete, x, y + Math.sign(x) * 0.3, 0.52);

// Carrinhos, com o comprimento no eixo x.
function car(color, x, y, z, angle, truck) {
  const g = new THREE.Group(), paint = mat({ color, roughness: 0.25, metalness: 0.35 });
  g.position.set(x, y, z);
  g.rotation.z = angle;
  scene.add(g);
  if (truck) {
    put(box(0.95, 0.6, 0.5, 0.05), white, -0.2, 0, 0.36, g);
    put(box(0.4, 0.58, 0.4, 0.1), paint, 0.55, 0, 0.3, g);
    put(box(0.08, 0.5, 0.17), glass, 0.74, 0, 0.37, g);
  } else {
    put(box(1.02, 0.54, 0.22, 0.1), paint, 0, 0, 0.2, g);
    put(box(0.56, 0.48, 0.22, 0.1), glass, -0.06, 0, 0.36, g);
    put(box(0.34, 0.46, 0.07, 0.03), paint, -0.09, 0, 0.47, g);
  }
  for (const wx of [-0.38, 0.38]) for (const wy of [-0.25, 0.25]) put(box(0.22, 0.1, 0.18, 0.05), tyre, wx, wy, 0.1, g);
}
car("#d8322a", -1.66, -2.25, 0.2, Math.PI / 2);
car("#2d6fc4", -2.44, 2.2, 0.2, -Math.PI / 2, true);
car("#eef0f2", 2.46, -1.9, 0.2, Math.PI / 2, true);
car("#f2b21d", 1.66, 2.25, 0.2, -Math.PI / 2);
car("#f2b21d", -0.55, -0.55, 1.19, 0.22);

// Parafusos da placa.
for (const x of [-3.75, 3.75])
  for (const y of [-3.75, 3.75]) {
    const s = put(new THREE.CylinderGeometry(0.17, 0.2, 0.14, 24), steel, x, y, 0.1);
    s.rotation.x = Math.PI / 2;
  }

const sun = new THREE.DirectionalLight("#ffe4c0", 2.7);
sun.position.set(-7, 9, 11);
sun.castShadow = true;
sun.shadow.mapSize.set(4096, 4096);
Object.assign(sun.shadow.camera, { left: -8, right: 8, top: 8, bottom: -8, near: 1, far: 40 });
sun.shadow.bias = -0.0004;
sun.shadow.radius = 5;
scene.add(sun, new THREE.HemisphereLight("#cfe2ff", "#3a3428", 0.55));

// Quase de frente, um pouco de baixo, para o relevo aparecer.
const camera = new THREE.PerspectiveCamera(16, 1, 1, 100);
const far = 5.12 / Math.tan((8 * Math.PI) / 180), tilt = 0.2;
camera.position.set(0, -far * Math.sin(tilt), far * Math.cos(tilt));
camera.lookAt(0, 0, 0);
renderer.render(scene, camera);
window.pronto = true;
