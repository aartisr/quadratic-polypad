"use client";

import {
  Atom,
  Dna,
  GalleryHorizontalEnd,
  Leaf,
  Microscope,
  RotateCcw,
  Shuffle,
  Sparkles,
  Sprout,
} from "lucide-react";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";

type Palette = "rainforest" | "chlorophyll" | "autumn" | "nocturne";

type FernOptions = {
  curl: number;
  dew: number;
  iterations: number;
  palette: Palette;
  seed: number;
  spread: number;
};

const palettes: Array<{ key: Palette; label: string }> = [
  { key: "rainforest", label: "Rainforest" },
  { key: "chlorophyll", label: "Chlorophyll" },
  { key: "autumn", label: "Autumn" },
  { key: "nocturne", label: "Nocturne" },
];

const transformRules = [
  {
    label: "stem",
    matrix: "[ 0  0 ; 0  .16 ]",
    probability: "1%",
    role: "central rib",
  },
  {
    label: "spine",
    matrix: "[ .85  .04 ; -.04  .85 ]",
    probability: "85%",
    role: "main upward growth",
  },
  {
    label: "left leaflet",
    matrix: "[ .20  -.26 ; .23  .22 ]",
    probability: "7%",
    role: "branch copy",
  },
  {
    label: "right leaflet",
    matrix: "[ -.15  .28 ; .26  .24 ]",
    probability: "7%",
    role: "branch copy",
  },
];

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

function makeRandom(seed: number) {
  let state = seed >>> 0;

  return () => {
    state = (1664525 * state + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

function hslForPalette(palette: Palette, t: number, branch: number, dew: number) {
  const shimmer = branch * 4 + dew * 8;

  if (palette === "chlorophyll") {
    return `hsla(${112 + t * 34 + shimmer}, ${58 + t * 8}%, ${18 + t * 46}%, 0.78)`;
  }

  if (palette === "autumn") {
    return `hsla(${30 + t * 44 + shimmer}, ${66 + t * 10}%, ${24 + t * 42}%, 0.78)`;
  }

  if (palette === "nocturne") {
    return `hsla(${176 + t * 86 + shimmer}, ${54 + t * 18}%, ${22 + t * 46}%, 0.82)`;
  }

  return `hsla(${130 + t * 42 + shimmer}, ${48 + t * 14}%, ${16 + t * 42}%, 0.78)`;
}

function drawFern(canvas: HTMLCanvasElement, options: FernOptions) {
  const shell = canvas.parentElement;

  if (!shell) {
    return;
  }

  const rect = shell.getBoundingClientRect();
  const width = Math.max(320, rect.width);
  const height = Math.max(420, rect.height);
  const ratio = window.devicePixelRatio || 1;
  const context = canvas.getContext("2d");

  if (!context) {
    return;
  }

  canvas.width = Math.floor(width * ratio);
  canvas.height = Math.floor(height * ratio);
  canvas.style.width = `${width}px`;
  canvas.style.height = `${height}px`;
  context.setTransform(ratio, 0, 0, ratio, 0, 0);
  context.clearRect(0, 0, width, height);

  const background = context.createLinearGradient(0, 0, width, height);
  if (options.palette === "nocturne") {
    background.addColorStop(0, "#111a1c");
    background.addColorStop(0.52, "#162320");
    background.addColorStop(1, "#283019");
  } else if (options.palette === "autumn") {
    background.addColorStop(0, "#fff8df");
    background.addColorStop(0.58, "#fbfdfb");
    background.addColorStop(1, "#eef6f3");
  } else {
    background.addColorStop(0, "#fbfdfb");
    background.addColorStop(0.5, "#eef6f3");
    background.addColorStop(1, "#f7f0d2");
  }
  context.fillStyle = background;
  context.fillRect(0, 0, width, height);

  const random = makeRandom(options.seed);
  let x = 0;
  let y = 0;
  const spread = options.spread;
  const curl = options.curl;

  for (let index = 0; index < options.iterations; index += 1) {
    const roll = random();
    let nextX = x;
    let nextY = y;
    let branch = 0;

    if (roll < 0.01) {
      nextX = 0;
      nextY = 0.16 * y;
      branch = 0;
    } else if (roll < 0.86) {
      nextX = 0.85 * x + (0.04 + curl * 0.04) * y;
      nextY = (-0.04 + curl * 0.018) * x + 0.85 * y + 1.6;
      branch = 1;
    } else if (roll < 0.93) {
      nextX = (0.2 + curl * 0.04) * x - 0.26 * spread * y;
      nextY = 0.23 * spread * x + (0.22 + curl * 0.02) * y + 1.6;
      branch = 2;
    } else {
      nextX = (-0.15 + curl * 0.03) * x + 0.28 * spread * y;
      nextY = 0.26 * spread * x + (0.24 - curl * 0.02) * y + 0.44;
      branch = 3;
    }

    x = nextX;
    y = nextY;

    if (index < 24) {
      continue;
    }

    const t = clamp(y / 10.2, 0, 1);
    const sx = width * (0.5 + (x + curl * 0.16) / (7.6 + spread * 0.8));
    const sy = height * (0.96 - y / 11);

    if (sx < -4 || sx > width + 4 || sy < -4 || sy > height + 4) {
      continue;
    }

    context.fillStyle = hslForPalette(options.palette, t, branch, options.dew);
    const size = 0.48 + t * 0.92 + options.dew * 0.16;
    context.fillRect(sx, sy, size, size);

    if (options.dew > 0 && t > 0.22 && random() < options.dew * 0.0018) {
      context.beginPath();
      context.fillStyle =
        options.palette === "nocturne"
          ? "rgba(199, 242, 244, 0.72)"
          : "rgba(255, 255, 255, 0.72)";
      context.arc(sx, sy, 1.2 + options.dew * 1.6, 0, Math.PI * 2);
      context.fill();
    }
  }

  context.strokeStyle =
    options.palette === "nocturne" ? "rgba(174, 227, 215, 0.3)" : "rgba(10, 86, 83, 0.22)";
  context.lineWidth = 2;
  context.beginPath();
  context.moveTo(width * 0.5, height * 0.94);
  context.bezierCurveTo(
    width * (0.5 + curl * 0.04),
    height * 0.72,
    width * (0.49 + curl * 0.08),
    height * 0.4,
    width * (0.5 + curl * 0.12),
    height * 0.1,
  );
  context.stroke();
}

function NatureSlider({
  label,
  max,
  min,
  onChange,
  step,
  value,
}: {
  label: string;
  max: number;
  min: number;
  onChange: (value: number) => void;
  step: number;
  value: number;
}) {
  return (
    <label className="nature-slider">
      <span>
        {label}
        <strong>{value.toLocaleString()}</strong>
      </span>
      <input
        max={max}
        min={min}
        onChange={(event) => onChange(Number(event.target.value))}
        step={step}
        type="range"
        value={value}
      />
    </label>
  );
}

function MiniFern({ delay }: { delay: number }) {
  const leaflets = Array.from({ length: 7 }, (_, index) => index);

  return (
    <svg className="mini-fern" role="img" viewBox="0 0 120 180">
      <title>Self-similar fern copy</title>
      <path d="M 60 168 C 58 122 62 76 60 18" />
      {leaflets.map((index) => {
        const y = 144 - index * 18;
        const size = 28 - index * 1.8;
        const side = index % 2 === 0 ? -1 : 1;

        return (
          <path
            d={`M 60 ${y} C ${60 + side * size * 0.45} ${y - 8} ${
              60 + side * size
            } ${y - 12} ${60 + side * size * 1.22} ${y - 26}`}
            key={index}
            style={{ transitionDelay: `${delay + index * 25}ms` }}
          />
        );
      })}
    </svg>
  );
}

export function NatureFractalPolypad() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [iterations, setIterations] = useState(76000);
  const [curl, setCurl] = useState(0);
  const [spread, setSpread] = useState(1);
  const [dew, setDew] = useState(0.3);
  const [seed, setSeed] = useState(7319);
  const [palette, setPalette] = useState<Palette>("rainforest");
  const options = useMemo(
    () => ({ curl, dew, iterations, palette, seed, spread }),
    [curl, dew, iterations, palette, seed, spread],
  );

  useEffect(() => {
    const canvas = canvasRef.current;

    if (!canvas) {
      return;
    }

    drawFern(canvas, options);

    const observer = new ResizeObserver(() => drawFern(canvas, options));
    const shell = canvas.parentElement;

    if (shell) {
      observer.observe(shell);
    }

    return () => observer.disconnect();
  }, [options]);

  const reset = () => {
    setIterations(76000);
    setCurl(0);
    setSpread(1);
    setDew(0.3);
    setSeed(7319);
    setPalette("rainforest");
  };

  return (
    <main className="nature-page">
      <aside className="nature-dock" aria-label="Nature fractal controls">
        <div className="nature-brand">
          <Leaf aria-hidden="true" size={25} />
          <div>
            <span>Fractal Herbarium</span>
            <strong>Barnsley fern as living math</strong>
          </div>
        </div>

        <div className="nature-formula">
          <span>iterated function system</span>
          <strong>x, y {"->"} one of four affine maps</strong>
        </div>

        <NatureSlider
          label="points"
          max={130000}
          min={15000}
          onChange={setIterations}
          step={5000}
          value={iterations}
        />
        <NatureSlider label="curl" max={0.7} min={-0.7} onChange={setCurl} step={0.05} value={curl} />
        <NatureSlider label="leaf spread" max={1.35} min={0.72} onChange={setSpread} step={0.03} value={spread} />
        <NatureSlider label="dew" max={1} min={0} onChange={setDew} step={0.05} value={dew} />

        <div className="palette-switcher" aria-label="Palette">
          {palettes.map((item) => (
            <button
              className={palette === item.key ? "active" : ""}
              key={item.key}
              onClick={() => setPalette(item.key)}
              type="button"
            >
              {item.label}
            </button>
          ))}
        </div>

        <div className="nature-actions">
          <button onClick={() => setSeed((current) => current + 97)} type="button">
            <Shuffle aria-hidden="true" size={18} />
            New specimen
          </button>
          <button onClick={reset} type="button">
            <RotateCcw aria-hidden="true" size={18} />
            Reset
          </button>
        </div>

        <nav className="nature-links" aria-label="Other pages">
          <Link href="/">Activity</Link>
          <Link href="/art">Quadratic art</Link>
          <Link href="/studio">Studio</Link>
          <Link href="/amplify">Submission</Link>
          <Link href="/seascape">Seascape</Link>
        </nav>
      </aside>

      <section className="nature-gallery" aria-labelledby="fractal-title">
        <header className="nature-header">
          <div>
            <p className="eyebrow">nature fractal mode</p>
            <h1 id="fractal-title">A Fern Grown From Four Rules</h1>
          </div>
          <div className="nature-meta">
            <Sprout aria-hidden="true" size={22} />
            <span>Self-similarity becomes a living form.</span>
          </div>
        </header>

        <section className="fern-stage" aria-label="Generated Barnsley fern">
          <canvas ref={canvasRef} />
          <div className="fern-stage-readout">
            <span>seed {seed}</span>
            <strong>{iterations.toLocaleString()} plotted points</strong>
          </div>
        </section>

        <section className="nature-grid">
          <article className="nature-panel specimen-panel">
            <GalleryHorizontalEnd aria-hidden="true" size={24} />
            <span>natural analogue</span>
            <strong>Fern fronds, leaflets, and branching ribs repeat the whole in miniature.</strong>
            <p>
              The page uses a Barnsley fern: one of the clearest examples of an iterated rule
              system producing a shape that feels botanical.
            </p>
          </article>

          <article className="nature-panel">
            <Microscope aria-hidden="true" size={24} />
            <span>self-similarity microscope</span>
            <div className="mini-fern-row">
              <MiniFern delay={0} />
              <MiniFern delay={70} />
              <MiniFern delay={140} />
            </div>
          </article>

          <article className="nature-panel">
            <Atom aria-hidden="true" size={24} />
            <span>rule table</span>
            <div className="rule-stack">
              {transformRules.map((rule) => (
                <div className="rule-card" key={rule.label}>
                  <strong>{rule.label}</strong>
                  <code>{rule.matrix}</code>
                  <small>
                    {rule.probability} | {rule.role}
                  </small>
                </div>
              ))}
            </div>
          </article>

          <article className="nature-panel dark">
            <Dna aria-hidden="true" size={24} />
            <span>why it matters</span>
            <strong>Complex form can emerge from tiny repeated instructions.</strong>
            <p>
              That is the deep bridge between math and nature: repetition, scaling, rotation,
              probability, and time can create structure that looks alive.
            </p>
          </article>

          <article className="nature-panel wide">
            <Sparkles aria-hidden="true" size={24} />
            <span>student prompt</span>
            <strong>What changes the identity of the fern, and what only changes its mood?</strong>
            <p>
              Compare curl, spread, point count, seed, and palette. The art changes, but the
              underlying four-rule organism remains recognizable.
            </p>
          </article>
        </section>
      </section>
    </main>
  );
}
