import { useEffect, useRef, useState, type ReactNode } from "react";
import { Eraser, Pause, Pencil, Play, RotateCcw, Spline } from "lucide-react";
import { CLASS_INFO, HEIGHTS, LEVEL, Sim, type Hud, type RoadClass, type Tool } from "@/game/engine";
import { WORLD } from "@/game/geom";
import { paint } from "@/game/paint";

const EMPTY: Hud = {
  spent: 0,
  budget: LEVEL.budget,
  overBudget: false,
  phase: "brief",
  speed: 1,
  peakLeft: LEVEL.peakSeconds,
  peakSeconds: LEVEL.peakSeconds,
  tool: "draw",
  cls: "street",
  elev: 0,
  note: LEVEL.brief,
  preview: "",
  cars: 0,
  arrived: 0,
  places: [],
};

function clock(seconds: number) {
  const s = Math.max(0, Math.ceil(seconds));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${m}:${r.toString().padStart(2, "0")}`;
}

function bandLabel(band: string) {
  if (band === "green") return "verde";
  if (band === "yellow") return "amarelo";
  return "vermelho";
}

export function MalhaGame() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const simRef = useRef<Sim | null>(null);
  const [hud, setHud] = useState<Hud>(EMPTY);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const sim = new Sim();
    simRef.current = sim;
    let last = performance.now();
    let acc = 0;
    let raf = 0;
    let frame = 0;

    const fit = () => {
      const parent = canvas.parentElement;
      if (!parent) return;
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const w = parent.clientWidth;
      const h = parent.clientHeight;
      canvas.width = Math.max(1, Math.floor(w * dpr));
      canvas.height = Math.max(1, Math.floor(h * dpr));
      canvas.style.width = `${w}px`;
      canvas.style.height = `${h}px`;
    };
    fit();
    const observer = new ResizeObserver(fit);
    if (canvas.parentElement) observer.observe(canvas.parentElement);

    const viewOf = () => {
      const w = canvas.clientWidth;
      const h = canvas.clientHeight;
      const scale = Math.min(w / WORLD.w, h / WORLD.h);
      return {
        scale,
        ox: (w - WORLD.w * scale) / 2,
        oy: (h - WORLD.h * scale) / 2,
      };
    };

    const draw = () => {
      const ctx = canvas.getContext("2d");
      if (!ctx) return;
      const dpr = canvas.width / Math.max(1, canvas.clientWidth);
      const view = viewOf();
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.fillStyle = "#5c783c";
      ctx.fillRect(0, 0, canvas.clientWidth, canvas.clientHeight);
      ctx.setTransform(dpr * view.scale, 0, 0, dpr * view.scale, dpr * view.ox, dpr * view.oy);
      paint(ctx, sim);
      canvas.style.cursor = sim.cursor;
    };

    const loop = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      acc += dt;
      while (acc >= 1 / 60) {
        sim.step(1 / 60);
        acc -= 1 / 60;
      }
      draw();
      frame++;
      if (frame % 6 === 0) setHud(sim.hud());
      raf = requestAnimationFrame(loop);
    };
    setHud(sim.hud());
    raf = requestAnimationFrame(loop);
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        sim.cancelDraft();
        setHud(sim.hud());
      }
    };
    window.addEventListener("keydown", onKey);
    return () => {
      cancelAnimationFrame(raf);
      observer.disconnect();
      window.removeEventListener("keydown", onKey);
    };
  }, []);

  const worldFromEvent = (event: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    const w = rect.width;
    const h = rect.height;
    const scale = Math.min(w / WORLD.w, h / WORLD.h);
    const ox = (w - WORLD.w * scale) / 2;
    const oy = (h - WORLD.h * scale) / 2;
    return {
      x: (event.clientX - rect.left - ox) / scale,
      y: (event.clientY - rect.top - oy) / scale,
    };
  };

  const sync = () => {
    const sim = simRef.current;
    if (sim) setHud(sim.hud());
  };

  const pickClass = (cls: RoadClass) => {
    const sim = simRef.current;
    if (!sim) return;
    sim.cls = cls;
    sim.tool = sim.tool === "erase" ? "draw" : sim.tool;
    sync();
  };

  const pickTool = (tool: Tool) => {
    simRef.current?.setTool(tool);
    sync();
  };

  const startLabel =
    hud.phase === "run" ? "Pausar" : hud.phase === "pause" ? "Continuar" : "Soltar trânsito";

  return (
    <main className="flex h-dvh flex-col bg-field text-ink">
      <div className="relative min-h-0 flex-1">
        <canvas
          ref={canvasRef}
          className="h-full w-full touch-none"
          onContextMenu={(event) => event.preventDefault()}
          onPointerLeave={() => {
            const sim = simRef.current;
            if (!sim) return;
            sim.hover = null;
            if (sim.draft.length === 0) sim.cursor = sim.tool === "erase" ? "cell" : "default";
          }}
          onPointerMove={(event) => simRef.current?.pointerMove(worldFromEvent(event))}
          onPointerDown={(event) => {
            if (event.button === 2) {
              simRef.current?.cancelDraft();
              sync();
              return;
            }
            if (event.button !== 0) return;
            simRef.current?.pointerDown(worldFromEvent(event));
            sync();
          }}
        />
        <div className="pointer-events-none absolute inset-x-0 top-3 flex justify-center px-3">
          <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1 rounded-2xl bg-paper px-4 py-2 text-sm font-semibold shadow-md">
            <span>
              <span className="mr-1 font-medium text-muted">Custo</span>
              <span data-hud="spent">${hud.spent.toLocaleString("pt-BR")}</span>
              <span className="ml-1 font-medium text-muted">
                de ${hud.budget.toLocaleString("pt-BR")}
              </span>
            </span>
            {hud.overBudget ? (
              <span className="font-medium text-accent-2">fora do orçamento</span>
            ) : null}
            <span className="font-medium text-muted" data-hud="peak">
              Relógio {clock(hud.phase === "build" || hud.phase === "brief" ? hud.peakSeconds : hud.peakLeft)}
            </span>
            <span className="font-medium text-muted" data-hud="flow">
              Fluxo {hud.cars} na via · {hud.arrived} chegaram
            </span>
          </div>
        </div>
        <div className="absolute top-3 right-3 flex flex-wrap justify-end gap-2">
          {[1, 2, 3].map((speed) => (
            <button
              key={speed}
              type="button"
              className={`h-11 rounded-full px-3 text-sm font-semibold shadow-md ${
                hud.speed === speed ? "bg-ink text-paper" : "bg-paper text-ink"
              }`}
              onClick={() => {
                simRef.current?.setSpeed(speed);
                sync();
              }}
            >
              {speed}×
            </button>
          ))}
          <button
            type="button"
            data-hud="start"
            className="inline-flex h-11 items-center gap-2 rounded-full bg-accent px-4 text-sm font-semibold text-paper shadow-md disabled:opacity-50"
            disabled={hud.phase === "brief"}
            onClick={() => {
              simRef.current?.tryStart();
              sync();
            }}
          >
            {hud.phase === "run" ? <Pause size={16} /> : <Play size={16} />}
            {startLabel}
          </button>
        </div>
        {hud.phase === "brief" ? (
          <div
            data-hud="brief"
            className="absolute inset-0 flex items-center justify-center bg-ink/40 p-6"
          >
            <div className="max-w-lg rounded-2xl bg-paper p-6 text-left shadow-xl">
              <p className="text-xs font-semibold tracking-wide text-muted uppercase">Briefing da fase</p>
              <h2 className="mt-1 font-display text-3xl text-ink">{LEVEL.title}</h2>
              <p className="mt-3 text-sm leading-6 text-ink">{LEVEL.brief}</p>
              <ul className="mt-3 space-y-1 text-sm text-muted">
                <li>Custo da obra contra o orçamento de ${LEVEL.budget.toLocaleString("pt-BR")}.</li>
                <li>Relógio do pico: {clock(LEVEL.peakSeconds)} depois de soltar o trânsito.</li>
                <li>Fluxo: cada saída precisa receber carros até o fim do pico.</li>
                <li>Ferramentas: reta, curva, rua, avenida, ponte, túnel e apagar.</li>
              </ul>
              <button
                type="button"
                data-hud="draw"
                className="mt-5 inline-flex h-11 items-center rounded-full bg-accent px-4 text-sm font-semibold text-paper"
                onClick={() => {
                  simRef.current?.dismissBrief();
                  sync();
                }}
              >
                Começar a desenhar
              </button>
            </div>
          </div>
        ) : null}
        {hud.note ? (
          <p
            data-hud="note"
            className="pointer-events-none absolute top-16 left-1/2 max-w-lg -translate-x-1/2 rounded-2xl bg-ink/85 px-4 py-2 text-center text-sm text-paper"
          >
            {hud.note}
          </p>
        ) : null}
        {hud.preview ? (
          <p className="pointer-events-none absolute bottom-3 left-1/2 -translate-x-1/2 rounded-md bg-paper px-3 py-1 text-xs font-medium shadow">
            {hud.preview}
          </p>
        ) : null}
        {hud.phase === "won" || hud.phase === "lost" ? (
          <div className="absolute inset-0 flex items-center justify-center bg-ink/35 p-6">
            <div className="max-w-sm rounded-2xl bg-paper p-6 text-center shadow-xl">
              <h2 className="font-display text-3xl text-ink">
                {hud.phase === "won" ? "Fase concluída" : "A saída falhou"}
              </h2>
              <p className="mt-2 text-sm text-muted">
                {hud.phase === "won"
                  ? hud.overBudget
                    ? "O pico acabou sem saída estourada. O gasto passou do orçamento."
                    : "O pico acabou sem saída estourada, dentro do orçamento."
                  : hud.note}
              </p>
              <button
                type="button"
                className="mt-4 inline-flex h-11 items-center gap-2 rounded-full bg-accent px-4 text-sm font-semibold text-paper"
                onClick={() => {
                  simRef.current?.reset();
                  sync();
                }}
              >
                <RotateCcw size={16} />
                Recomeçar
              </button>
            </div>
          </div>
        ) : null}
      </div>

      <footer className="shrink-0 border-t border-line bg-paper px-3 py-3">
        <div className="mx-auto flex max-w-5xl flex-col gap-3 lg:flex-row lg:items-end">
          <div className="flex gap-2">
            <ToolButton active={hud.tool === "draw"} label="Reta" onClick={() => pickTool("draw")}>
              <Pencil size={16} />
            </ToolButton>
            <ToolButton active={hud.tool === "curve"} label="Curva" onClick={() => pickTool("curve")}>
              <Spline size={16} />
            </ToolButton>
            <ToolButton active={hud.tool === "erase"} label="Apagar" onClick={() => pickTool("erase")}>
              <Eraser size={16} />
            </ToolButton>
          </div>

          <div className="grid flex-1 grid-cols-2 gap-2">
            {(["street", "avenue"] as RoadClass[]).map((cls) => {
              const info = CLASS_INFO[cls];
              return (
                <button
                  key={cls}
                  type="button"
                  onClick={() => pickClass(cls)}
                  className={`rounded-xl border px-2 py-2 text-left ${
                    hud.cls === cls && hud.tool !== "erase"
                      ? "border-accent bg-white"
                      : "border-line bg-paper-2"
                  }`}
                >
                  <RoadSwatch cls={cls} />
                  <span className="mt-1 block text-sm font-semibold">{info.label}</span>
                  <span className="block text-xs text-muted">
                    ${info.rate}/m · {info.lanes}+{info.lanes}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {HEIGHTS.map((h) => (
              <button
                key={h.elev}
                type="button"
                onClick={() => {
                  const sim = simRef.current;
                  if (!sim) return;
                  sim.elev = h.elev;
                  sync();
                }}
                className={`h-11 rounded-lg border px-3 text-sm font-semibold ${
                  hud.elev === h.elev ? "border-accent bg-white text-accent" : "border-line bg-paper-2"
                }`}
              >
                {h.label}
              </button>
            ))}
            <button
              type="button"
              className="inline-flex h-11 items-center gap-1 rounded-lg border border-line px-3 text-sm font-semibold"
              onClick={() => {
                simRef.current?.reset();
                sync();
              }}
            >
              <RotateCcw size={15} />
              Recomeçar
            </button>
          </div>
        </div>
        <p className="mx-auto mt-2 max-w-5xl text-xs text-muted">
          {LEVEL.title}. Clique num pontinho branco e depois no outro. Curva pede o meio. Botão
          direito ou Esc cancela. Fluxo: {hud.cars} na via, {hud.arrived} chegaram.
        </p>
        <div className="mx-auto mt-2 flex max-w-5xl flex-wrap gap-3 text-xs text-muted">
          {hud.places.map((place) => (
            <span key={place.id} data-meter={place.id} data-band={place.band}>
              <i
                className="mr-1 inline-block size-2 rounded-full"
                style={{
                  background:
                    place.band === "green" ? "#2f7a4a" : place.band === "yellow" ? "#c4922a" : "#b03a32",
                }}
              />
              {place.name}{" "}
              {hud.phase === "build" || hud.phase === "brief"
                ? "à espera"
                : `${bandLabel(place.band)} ${Math.round(Math.min(1, place.load) * 100)}%`}
            </span>
          ))}
        </div>
      </footer>
    </main>
  );
}

function ToolButton({
  active,
  label,
  onClick,
  children,
}: {
  active: boolean;
  label: string;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`inline-flex h-11 items-center gap-1 rounded-lg border px-3 text-sm font-semibold ${
        active ? "border-accent bg-white text-accent" : "border-line bg-paper-2"
      }`}
    >
      {children}
      {label}
    </button>
  );
}

function RoadSwatch({ cls }: { cls: RoadClass }) {
  const bar = cls === "street" ? "h-2 bg-asphalt shadow-[0_0_0_3px_#efe4cc]" : "h-3 bg-asphalt";
  return (
    <span className="flex h-6 items-center">
      <span className={`block w-full rounded-sm ${bar}`} />
    </span>
  );
}
