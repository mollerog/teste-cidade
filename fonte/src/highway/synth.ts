// Todos os sons do jogo, feitos aqui mesmo com a Web Audio: não há arquivo de áudio
// nem nada de terceiros, e a música é composição própria do jogo.
// Cada função só agenda o som num instante do contexto recebido.

type Ctx = BaseAudioContext;

const hz = (midi: number) => 440 * 2 ** ((midi - 69) / 12);

const noises = new WeakMap<Ctx, AudioBuffer>();
/** Dois segundos de chiado, reaproveitados por tudo que precisa de ruído. */
export function noise(ctx: Ctx) {
  let buffer = noises.get(ctx);
  if (!buffer) {
    buffer = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    // Gerador próprio, para o som sair igual toda vez.
    let seed = 1;
    for (let i = 0; i < data.length; i++) {
      seed = (seed * 16807) % 2147483647;
      data[i] = (seed / 2147483647) * 2 - 1;
    }
    noises.set(ctx, buffer);
  }
  return buffer;
}

/** Envelope: sobe em `attack`, fica até `hold` e some em `release`. */
function envelope(ctx: Ctx, out: AudioNode, at: number, peak: number, attack: number, hold: number, release: number) {
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0, at);
  gain.gain.linearRampToValueAtTime(peak, at + attack);
  gain.gain.setValueAtTime(peak, at + attack + hold);
  gain.gain.exponentialRampToValueAtTime(0.0001, at + attack + hold + release);
  gain.connect(out);
  return gain;
}

type Note = { type?: OscillatorType; peak: number; attack?: number; hold?: number; release: number; cut?: number; bend?: number; detune?: number };

function tone(ctx: Ctx, out: AudioNode, at: number, freq: number, n: Note) {
  const { type = "sine", attack = 0.005, hold = 0, release } = n;
  const end = at + attack + hold + release;
  const osc = ctx.createOscillator();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, at);
  if (n.bend) osc.frequency.exponentialRampToValueAtTime(n.bend, end);
  osc.detune.value = n.detune ?? 0;
  let into: AudioNode = envelope(ctx, out, at, n.peak, attack, hold, release);
  if (n.cut) {
    const low = ctx.createBiquadFilter();
    low.type = "lowpass";
    low.frequency.value = n.cut;
    low.connect(into);
    into = low;
  }
  osc.connect(into);
  osc.start(at);
  osc.stop(end + 0.05);
}

function hiss(ctx: Ctx, out: AudioNode, at: number, type: BiquadFilterType, freq: number, peak: number, release: number, attack = 0.002) {
  const source = ctx.createBufferSource();
  source.buffer = noise(ctx);
  const filter = ctx.createBiquadFilter();
  filter.type = type;
  filter.frequency.value = freq;
  source.connect(filter);
  filter.connect(envelope(ctx, out, at, peak, attack, 0, release));
  source.start(at, (at * 0.73) % 1);
  source.stop(at + attack + release + 0.05);
}

// ---- Música ----
const BEAT = 60 / 84;
/** Uma volta: oito compassos de quatro tempos. */
export const BARS = 8;
export const BAR = BEAT * 4;
/** Baixo e acorde de cada compasso, em notas MIDI. */
const CHORDS: [number, number[]][] = [
  [41, [57, 60, 64]], [40, [55, 59, 62]], [38, [53, 57, 60]], [43, [53, 59, 62]],
  [41, [57, 60, 64]], [45, [55, 60, 64]], [38, [53, 57, 60]], [43, [55, 59, 65]],
];
/** Melodia: [tempo dentro do compasso, nota]. */
const TUNE: [number, number][][] = [
  [[0, 72], [1.5, 76], [2.5, 74]],
  [[0, 71], [2, 67], [3, 69]],
  [[0.5, 69], [1.5, 72], [3, 77]],
  [[0, 74], [2.5, 71]],
  [[0, 72], [1.5, 76], [2.5, 79]],
  [[0, 76], [2, 72], [3.5, 71]],
  [[0, 69], [1, 72], [2, 74]],
  [[0.5, 71], [2, 74], [3, 67]],
];

/** Agenda um compasso. Na volta par a melodia descansa, para não cansar. */
export function bar(ctx: Ctx, out: AudioNode, at: number, index: number) {
  const i = index % BARS;
  const quiet = Math.floor(index / BARS) % 2 === 1;
  const [root, chord] = CHORDS[i];
  // Fundo macio: duas ondas quase iguais por nota.
  for (const note of chord) {
    for (const detune of [-6, 6]) tone(ctx, out, at, hz(note), { type: "triangle", peak: 0.035, attack: 0.6, hold: BAR - 1, release: 1.4, cut: 1100, detune });
  }
  for (const beat of [0, 2.5]) tone(ctx, out, at + beat * BEAT, hz(root), { peak: 0.16, attack: 0.02, release: 1.1 });
  // Dedilhado do acorde em colcheias.
  [0, 1, 2, 1, 0, 1, 2, 1].forEach((k, n) => tone(ctx, out, at + n * BEAT * 0.5, hz(chord[k] + 12), { type: "triangle", peak: n % 2 ? 0.018 : 0.03, release: 0.35, cut: 2400 }));
  // Marcação leve, como um chocalho.
  for (const beat of [1, 3]) hiss(ctx, out, at + beat * BEAT, "highpass", 6500, 0.025, 0.09);
  if (quiet) return;
  for (const [beat, note] of TUNE[i]) {
    tone(ctx, out, at + beat * BEAT, hz(note), { peak: 0.09, attack: 0.01, release: 1.1 });
    tone(ctx, out, at + beat * BEAT, hz(note + 12), { peak: 0.014, release: 0.4 });
  }
}

// ---- Efeitos ----
/** Buzina de dois tons. `voice` de 0 a 1 muda o carro; `far` abaixa. */
export function horn(ctx: Ctx, out: AudioNode, at: number, voice = 0.5, far = 1) {
  const base = 330 + voice * 130;
  const long = voice > 0.6 ? 0.32 : 0.14;
  const twice = voice < 0.3;
  for (const start of twice ? [at, at + 0.22] : [at]) {
    for (const f of [base, base * 1.26]) tone(ctx, out, start, f, { type: "square", peak: 0.07 * far, attack: 0.015, hold: long, release: 0.06, cut: 1700 });
  }
}

export const SOUNDS = {
  /** Botão da interface. */
  clique: (ctx: Ctx, out: AudioNode, at: number) => tone(ctx, out, at, 1250, { peak: 0.12, release: 0.05, bend: 800 }),
  /** Via assentada: duas batidas de obra e um brilho. */
  construir: (ctx: Ctx, out: AudioNode, at: number) => {
    for (const [d, f] of [[0, 190], [0.11, 240]]) {
      tone(ctx, out, at + d, f, { type: "triangle", peak: 0.45, release: 0.13, bend: f * 0.5 });
      hiss(ctx, out, at + d, "bandpass", 1900, 0.22, 0.06);
    }
    tone(ctx, out, at + 0.2, hz(84), { peak: 0.08, release: 0.3 });
  },
  /** Demolição: entulho caindo. */
  demolir: (ctx: Ctx, out: AudioNode, at: number) => {
    hiss(ctx, out, at, "lowpass", 900, 0.55, 0.5, 0.01);
    tone(ctx, out, at, 95, { type: "triangle", peak: 0.4, release: 0.3, bend: 40 });
    [0.09, 0.17, 0.23, 0.34].forEach((d, i) => hiss(ctx, out, at + d, "bandpass", 700 + i * 420, 0.25, 0.05));
  },
  desfazer: (ctx: Ctx, out: AudioNode, at: number) => tone(ctx, out, at, 660, { type: "triangle", peak: 0.16, release: 0.14, bend: 330 }),
  /** Carro quebrando: estouro e lata. */
  quebrou: (ctx: Ctx, out: AudioNode, at: number) => {
    hiss(ctx, out, at, "lowpass", 2600, 0.5, 0.25);
    tone(ctx, out, at, 130, { type: "sawtooth", peak: 0.25, release: 0.35, bend: 45, cut: 900 });
    horn(ctx, out, at + 0.4, 0.8, 0.8);
  },
  /** Bipe de ré do guincho. */
  guincho: (ctx: Ctx, out: AudioNode, at: number) => {
    for (const d of [0, 0.4, 0.8]) tone(ctx, out, at + d, 990, { type: "square", peak: 0.07, hold: 0.18, release: 0.03, cut: 2500 });
  },
  venceu: (ctx: Ctx, out: AudioNode, at: number) => {
    [72, 76, 79, 84].forEach((n, i) => tone(ctx, out, at + i * 0.13, hz(n), { type: "triangle", peak: 0.2, hold: i === 3 ? 0.3 : 0, release: i === 3 ? 0.9 : 0.25 }));
  },
  perdeu: (ctx: Ctx, out: AudioNode, at: number) => {
    [67, 63, 60].forEach((n, i) => tone(ctx, out, at + i * 0.24, hz(n), { type: "triangle", peak: 0.22, hold: i === 2 ? 0.25 : 0, release: i === 2 ? 0.8 : 0.22 }));
  },
};
export type Sound = keyof typeof SOUNDS;

/** Som contínuo, que começa mudo: o volume segue o que acontece no mapa. */
function bed(ctx: Ctx, out: AudioNode, type: BiquadFilterType, freq: number) {
  const source = ctx.createBufferSource();
  source.buffer = noise(ctx);
  source.loop = true;
  const filter = ctx.createBiquadFilter();
  filter.type = type;
  filter.frequency.value = freq;
  const gain = ctx.createGain();
  gain.gain.value = 0;
  source.connect(filter);
  filter.connect(gain);
  gain.connect(out);
  source.start();
  return gain.gain;
}

/** O ronco dos carros (grave) e a chuva. */
export const beds = (ctx: Ctx, out: AudioNode) => ({ road: bed(ctx, out, "lowpass", 320), rain: bed(ctx, out, "highpass", 1800) });
