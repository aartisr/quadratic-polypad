"use client";

import {
  BadgeCheck,
  Boxes,
  GalleryHorizontalEnd,
  Grip,
  Lightbulb,
  MoveHorizontal,
  Palette,
  RotateCcw,
  Sparkles,
} from "lucide-react";
import Link from "next/link";
import type { CSSProperties, PointerEvent } from "react";
import { useMemo, useRef, useState } from "react";

type Preset = {
  label: string;
  m: number;
  n: number;
};

const presets: Preset[] = [
  { label: "Starter bloom", m: 3, n: 4 },
  { label: "Golden grid", m: 2, n: 5 },
  { label: "Square garden", m: 4, n: 4 },
  { label: "Tall fern gate", m: 1, n: 6 },
  { label: "Dense mosaic", m: 5, n: 6 },
];

const graphWidth = 680;
const graphHeight = 360;

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

function equation(m: number, n: number) {
  return `x^2 + ${m + n}x + ${m * n} = 0`;
}

function evaluate(m: number, n: number, x: number) {
  return (x + m) * (x + n);
}

function buildGraph(m: number, n: number) {
  const xMin = -Math.max(m, n) - 3;
  const xMax = 2;
  const points: Array<[number, number]> = [];
  const yValues = [0];

  for (let index = 0; index <= 160; index += 1) {
    const x = xMin + ((xMax - xMin) * index) / 160;
    const y = evaluate(m, n, x);
    points.push([x, y]);
    yValues.push(y);
  }

  const yMinRaw = Math.min(...yValues);
  const yMaxRaw = Math.max(...yValues);
  const ySpan = Math.max(yMaxRaw - yMinRaw, 2);
  const yMin = yMinRaw - ySpan * 0.18;
  const yMax = yMaxRaw + ySpan * 0.18;
  const xToSvg = (x: number) => ((x - xMin) / (xMax - xMin)) * graphWidth;
  const yToSvg = (y: number) => graphHeight - ((y - yMin) / (yMax - yMin)) * graphHeight;
  const path = points
    .map(([x, y], index) => `${index === 0 ? "M" : "L"} ${xToSvg(x).toFixed(2)} ${yToSvg(y).toFixed(2)}`)
    .join(" ");

  return { path, xMax, xMin, xToSvg, yMax, yMin, yToSvg };
}

function FactorSlider({
  label,
  onChange,
  value,
}: {
  label: string;
  onChange: (value: number) => void;
  value: number;
}) {
  return (
    <label className="amp-slider">
      <span>
        {label}
        <strong>x + {value}</strong>
      </span>
      <input
        max="6"
        min="1"
        onChange={(event) => onChange(Number(event.target.value))}
        step="1"
        type="range"
        value={value}
      />
    </label>
  );
}

function TileRectangle({ m, n }: { m: number; n: number }) {
  return (
    <div
      className="amp-tile-rectangle"
      style={
        {
          "--amp-m": m,
          "--amp-n": n,
        } as CSSProperties
      }
    >
      <div className="amp-side-label top">x + {n}</div>
      <div className="amp-side-label left">x + {m}</div>
      <div className="amp-x-square">
        x<sup>2</sup>
      </div>
      <div className="amp-x-strip horizontal">
        {Array.from({ length: n }, (_, index) => (
          <span key={`h-${index}`}>x</span>
        ))}
      </div>
      <div className="amp-x-strip vertical">
        {Array.from({ length: m }, (_, index) => (
          <span key={`v-${index}`}>x</span>
        ))}
      </div>
      <div className="amp-unit-grid">
        {Array.from({ length: m * n }, (_, index) => (
          <span key={`u-${index}`}>1</span>
        ))}
      </div>
    </div>
  );
}

function RootGraph({
  m,
  n,
  setM,
  setN,
}: {
  m: number;
  n: number;
  setM: (value: number) => void;
  setN: (value: number) => void;
}) {
  const [dragging, setDragging] = useState<"m" | "n" | null>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);
  const graph = useMemo(() => buildGraph(m, n), [m, n]);
  const roots = [
    { id: "m" as const, label: `-${m}`, set: setM, value: -m },
    { id: "n" as const, label: `-${n}`, set: setN, value: -n },
  ];
  const vertexX = -(m + n) / 2;
  const vertexY = evaluate(m, n, vertexX);

  const pointerToX = (event: PointerEvent<SVGSVGElement>) => {
    const rect = svgRef.current?.getBoundingClientRect();

    if (!rect) {
      return 0;
    }

    const relativeX = clamp((event.clientX - rect.left) / rect.width, 0, 1);
    return graph.xMin + relativeX * (graph.xMax - graph.xMin);
  };

  const moveRoot = (event: PointerEvent<SVGSVGElement>) => {
    if (!dragging) {
      return;
    }

    const nextFactor = clamp(Math.round(-pointerToX(event)), 1, 6);

    if (dragging === "m") {
      setM(nextFactor);
    } else {
      setN(nextFactor);
    }
  };

  const stopDrag = (event: PointerEvent<SVGSVGElement>) => {
    if (dragging) {
      svgRef.current?.releasePointerCapture(event.pointerId);
    }
    setDragging(null);
  };

  return (
    <svg
      className="amp-graph"
      onPointerLeave={stopDrag}
      onPointerMove={moveRoot}
      onPointerUp={stopDrag}
      ref={svgRef}
      role="img"
      viewBox={`0 0 ${graphWidth} ${graphHeight}`}
    >
      <title>Quadratic graph with draggable roots</title>
      <rect className="amp-graph-bg" height={graphHeight} width={graphWidth} />
      {Array.from({ length: 9 }, (_, index) => {
        const x = (graphWidth / 8) * index;
        return <line className="amp-grid-line" key={`x-${index}`} x1={x} x2={x} y1="0" y2={graphHeight} />;
      })}
      {Array.from({ length: 6 }, (_, index) => {
        const y = (graphHeight / 5) * index;
        return <line className="amp-grid-line" key={`y-${index}`} x1="0" x2={graphWidth} y1={y} y2={y} />;
      })}
      <line className="amp-axis" x1="0" x2={graphWidth} y1={graph.yToSvg(0)} y2={graph.yToSvg(0)} />
      {graph.xMin <= 0 && graph.xMax >= 0 ? (
        <line className="amp-axis" x1={graph.xToSvg(0)} x2={graph.xToSvg(0)} y1="0" y2={graphHeight} />
      ) : null}
      <path className="amp-curve-shadow" d={graph.path} />
      <path className="amp-curve" d={graph.path} />
      <circle className="amp-vertex" cx={graph.xToSvg(vertexX)} cy={graph.yToSvg(vertexY)} r="9" />
      {roots.map((root) => (
        <g className="amp-root-handle" key={root.id}>
          <line x1={graph.xToSvg(root.value)} x2={graph.xToSvg(root.value)} y1={graph.yToSvg(0)} y2={graphHeight} />
          <circle
            cx={graph.xToSvg(root.value)}
            cy={graph.yToSvg(0)}
            onPointerDown={(event) => {
              event.preventDefault();
              setDragging(root.id);
              svgRef.current?.setPointerCapture(event.pointerId);
            }}
            r={dragging === root.id ? 18 : 14}
          />
          <text x={graph.xToSvg(root.value)} y={graph.yToSvg(0) - 25}>
            {root.label}
          </text>
        </g>
      ))}
    </svg>
  );
}

function QuadraticBloom({ m, n }: { m: number; n: number }) {
  const unitCount = m * n;
  const xTileCount = m + n;
  const petals = Array.from({ length: unitCount }, (_, index) => index);
  const rays = Array.from({ length: xTileCount }, (_, index) => index);
  const rings = Array.from({ length: Math.max(m, n) }, (_, index) => index);

  return (
    <svg className="amp-bloom" role="img" viewBox="0 0 720 720">
      <title>Geometric artwork generated from the factor rectangle</title>
      <defs>
        <linearGradient id="amp-petal-gradient" x1="0%" x2="100%" y1="0%" y2="100%">
          <stop offset="0%" stopColor="#f7d879" />
          <stop offset="48%" stopColor="#8bd9c7" />
          <stop offset="100%" stopColor="#4867a8" />
        </linearGradient>
      </defs>
      <rect className="amp-bloom-bg" height="720" width="720" />
      {rings.map((ring) => (
        <polygon
          className="amp-bloom-polygon"
          key={`ring-${ring}`}
          points="360,86 596,223 596,497 360,634 124,497 124,223"
          style={{
            opacity: 0.1 + ring * 0.045,
            transform: `rotate(${ring * 7 + m * 2}deg) scale(${1 - ring * 0.075})`,
            transformOrigin: "360px 360px",
          }}
        />
      ))}
      {rays.map((ray) => (
        <rect
          className="amp-bloom-ray"
          height="242"
          key={`ray-${ray}`}
          rx="8"
          style={{
            transform: `translate(348px, 92px) rotate(${(360 / xTileCount) * ray}deg)`,
            transformOrigin: "12px 268px",
          }}
          width="24"
        />
      ))}
      {petals.map((petal) => (
        <path
          className="amp-bloom-petal"
          d="M 360 115 C 405 188 407 258 360 322 C 313 258 315 188 360 115 Z"
          key={`petal-${petal}`}
          style={{
            opacity: 0.48 + (petal % Math.max(m, n)) * 0.045,
            transform: `rotate(${(360 / unitCount) * petal + (petal % 2) * 4}deg) scale(${
              0.68 + (petal % m) * 0.035
            })`,
            transformOrigin: "360px 360px",
          }}
        />
      ))}
      <circle className="amp-bloom-core" cx="360" cy="360" r="78" />
      <text className="amp-bloom-count" x="360" y="350">
        {unitCount}
      </text>
      <text className="amp-bloom-caption" x="360" y="382">
        unit petals
      </text>
      <text className="amp-bloom-caption small" x="360" y="415">
        {xTileCount} x-ribs | roots -{m}, -{n}
      </text>
    </svg>
  );
}

export function AmplifyPolypad() {
  const [m, setM] = useState(3);
  const [n, setN] = useState(4);
  const b = m + n;
  const c = m * n;
  const isSquare = m === n;

  return (
    <main className="amp-page">
      <aside className="amp-dock" aria-label="Submission polypad controls">
        <div className="amp-brand">
          <Sparkles aria-hidden="true" size={24} />
          <div>
            <span>Quadratic Bloom</span>
            <strong>virtual manipulative + geometric art</strong>
          </div>
        </div>

        <div className="amp-equation-card">
          <span>current model</span>
          <strong>{equation(m, n)}</strong>
          <small>(x + {m})(x + {n}) = 0</small>
        </div>

        <FactorSlider label="vertical factor" onChange={setM} value={m} />
        <FactorSlider label="horizontal factor" onChange={setN} value={n} />

        <div className="amp-presets">
          {presets.map((preset) => (
            <button
              key={preset.label}
              onClick={() => {
                setM(preset.m);
                setN(preset.n);
              }}
              type="button"
            >
              {preset.label}
            </button>
          ))}
        </div>

        <button
          className="amp-reset"
          onClick={() => {
            setM(3);
            setN(4);
          }}
          type="button"
        >
          <RotateCcw aria-hidden="true" size={18} />
          Reset bloom
        </button>

        <nav className="amp-links" aria-label="Other pages">
          <Link href="/">Activity</Link>
          <Link href="/art">Observatory</Link>
          <Link href="/fractal">Fractal</Link>
          <Link href="/seascape">Seascape</Link>
        </nav>
      </aside>

      <section className="amp-gallery" aria-labelledby="amp-title">
        <header className="amp-header">
          <div>
            <p className="eyebrow">Amplify-ready polypad submission</p>
            <h1 id="amp-title">Build the Equation. Grow the Artwork.</h1>
          </div>
          <div className="amp-meta">
            <GalleryHorizontalEnd aria-hidden="true" size={21} />
            <span>Every tile, root, and petal is generated by the same factors.</span>
          </div>
        </header>

        <section className="amp-hero-grid">
          <article className="amp-card amp-manipulative" aria-label="Virtual tile manipulative">
            <div className="amp-card-title">
              <Boxes aria-hidden="true" size={22} />
              <span>Virtual tile manipulative</span>
            </div>
            <TileRectangle m={m} n={n} />
            <div className="amp-readout-grid">
              <div>
                <span>x-tiles</span>
                <strong>{b}</strong>
              </div>
              <div>
                <span>unit tiles</span>
                <strong>{c}</strong>
              </div>
              <div>
                <span>shape type</span>
                <strong>{isSquare ? "perfect square" : "rectangle"}</strong>
              </div>
            </div>
          </article>

          <article className="amp-card amp-artwork" aria-label="Geometric artwork generated by the tiles">
            <div className="amp-card-title">
              <Palette aria-hidden="true" size={22} />
              <span>Generated geometric artwork</span>
            </div>
            <QuadraticBloom m={m} n={n} />
          </article>
        </section>

        <section className="amp-lab-grid">
          <article className="amp-card">
            <div className="amp-card-title">
              <MoveHorizontal aria-hidden="true" size={22} />
              <span>Drag the roots</span>
            </div>
            <p className="amp-panel-copy">
              Move either blue root on the graph. The tile rectangle and artwork rebuild from
              the new factor pair.
            </p>
            <RootGraph m={m} n={n} setM={setM} setN={setN} />
          </article>

          <article className="amp-card amp-proof-card">
            <div className="amp-card-title">
              <Lightbulb aria-hidden="true" size={22} />
              <span>Student insight</span>
            </div>
            <div className="amp-proof-steps">
              <div>
                <span>area model</span>
                <strong>
                  x<sup>2</sup> + {m}x + {n}x + {c}
                </strong>
              </div>
              <div>
                <span>combine like terms</span>
                <strong>{equation(m, n)}</strong>
              </div>
              <div>
                <span>factor form</span>
                <strong>(x + {m})(x + {n}) = 0</strong>
              </div>
              <div>
                <span>solutions</span>
                <strong>
                  x = -{m}, -{n}
                </strong>
              </div>
            </div>
          </article>

          <article className="amp-card amp-submission-card">
            <div className="amp-card-title">
              <BadgeCheck aria-hidden="true" size={22} />
              <span>Why this is submission-worthy</span>
            </div>
            <ul>
              <li>Students manipulate factors, tiles, roots, graph, and artwork as one system.</li>
              <li>The unit count becomes visual art, so factoring has a creative payoff.</li>
              <li>The same model supports exploration, explanation, and quick assessment.</li>
              <li>It is generic: changing two factors creates an entire family of quadratics.</li>
            </ul>
          </article>

          <article className="amp-card amp-prompt-card">
            <div className="amp-card-title">
              <Grip aria-hidden="true" size={22} />
              <span>Classroom prompt</span>
            </div>
            <strong>
              Create a bloom with exactly {c} unit petals. Explain how its rectangle, graph,
              and roots prove your equation.
            </strong>
          </article>
        </section>
      </section>
    </main>
  );
}
