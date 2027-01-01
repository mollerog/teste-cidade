import { useEffect, useRef, useState, type ReactNode } from "react";
import { Eraser, Pause, Pencil, Play, RotateCcw, Spline, Check, X } from "lucide-react";
import { CLASS_INFO, HEIGHTS, Sim, type Hud, type RoadClass, type Tool } from "@/game/engine";
import { WORLD } from "@/game/geom";
import { paint } from "@/game/paint";

const EMPTY: Hud = {
  budget: 14000,
  playing: false,
  won: false,
  tool: "draw",
  cls: "avenue",
  elev: 0,
  note: "",
  preview: "",
  towns: [],
};

export function MalhaGame() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const simRef = useRef<Sim | null>(null);
  const [hud, setHud] = useState<Hud>(EMPTY);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const sim = new Sim();
    simRef.current = sim;
    let frame = 0;
    let last = performance.now();
    let acc = 0;
    let raf = 0;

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
      ctx.fillStyle = "#8ea356";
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
          <div className="rounded-full bg-paper px-4 py-2 text-sm font-semibold shadow-md">
            ${hud.budget.toLocaleString("pt-BR")}
            <span className="ml-2 font-medium text-muted">de $14.000</span>
          </div>
        </div>
        <div className="absolute top-3 right-3 flex gap-2">
          <button
            type="button"
            className="inline-flex h-11 items-center gap-2 rounded-full bg-accent px-4 text-sm font-semibold text-paper shadow-md"
            onClick={() => {
              simRef.current?.togglePlay();
              sync();
            }}
          >
            {hud.playing ? <Pause size={16} /> : <Play size={16} />}
            {hud.playing ? "Parar" : "Abrir tráfego"}
          </button>
        </div>
        {hud.note ? (
          <p className="pointer-events-none absolute top-16 left-1/2 max-w-md -translate-x-1/2 rounded-full bg-ink/80 px-4 py-2 text-center text-sm text-paper">
            {hud.note}
          </p>
        ) : null}
        {hud.preview ? (
          <p className="pointer-events-none absolute bottom-3 left-1/2 -translate-x-1/2 rounded-md bg-paper px-3 py-1 text-xs font-medium shadow">
            {hud.preview}
          </p>
        ) : null}
        {hud.won ? (
          <div className="absolute inset-0 flex items-center justify-center bg-ink/35 p-6">
            <div className="max-w-sm rounded-2xl bg-paper p-6 text-center shadow-xl">
              <h2 className="font-display text-3xl text-ink">A malha aguenta</h2>
              <p className="mt-2 text-sm text-muted">
                Aurora, Bruma e Cais ficaram no verde ao mesmo tempo. Dá para gastar menos na próxima.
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

          <div className="grid flex-1 grid-cols-3 gap-2">
            {(["street", "avenue", "highway"] as RoadClass[]).map((cls) => {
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
              className="inline-flex h-11 items-center gap-1 rounded-lg border border-line bg-paper-2 px-3 text-sm font-semibold"
              onClick={() => {
                simRef.current?.finishDraft();
                sync();
              }}
            >
              <Check size={15} />
              Fechar
            </button>
            <button
              type="button"
              className="inline-flex h-11 items-center gap-1 rounded-lg border border-line bg-paper-2 px-3 text-sm font-semibold"
              onClick={() => {
                simRef.current?.cancelDraft();
                sync();
              }}
            >
              <X size={15} />
            </button>
            <button
              type="button"
              className="inline-flex h-11 items-center gap-1 rounded-lg border border-line px-3 text-sm font-semibold"
              onClick={() => {
                simRef.current?.reset();
                sync();
              }}
            >
              <RotateCcw size={15} />
            </button>
          </div>
        </div>
        <p className="mx-auto mt-2 max-w-5xl text-xs text-muted">
          Clique num pontinho branco e depois no outro. Um clique no chão, no meio, marca um canto. Botão direito ou Esc cancela.
        </p>
        <div className="mx-auto mt-2 flex max-w-5xl gap-3 text-xs text-muted">
          {hud.towns.map((town) => (
            <span key={town.id}>
              <i
                className="mr-1 inline-block size-2 rounded-full"
                style={{ background: town.meter >= 1 ? "#2f6b45" : town.meter >= 0.55 ? "#c48a3a" : "#a33b32" }}
              />
              {town.name} {Math.round(Math.min(1, town.meter) * 100)}%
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
  const bar =
    cls === "street" ? "h-2 bg-asphalt shadow-[0_0_0_3px_#e4dcc8]" : cls === "avenue" ? "h-3 bg-asphalt" : "h-4 bg-asphalt";
  return (
    <span className="flex h-6 items-center">
      <span className={`block w-full rounded-sm ${bar}`} />
    </span>
  );
}
