"use client";

import {
  Aperture,
  BadgeInfo,
  Blend,
  GalleryHorizontalEnd,
  Gem,
  RotateCcw,
  Sparkles,
} from "lucide-react";
import Link from "next/link";
import type { CSSProperties } from "react";
import { useMemo, useState } from "react";

type Coefficients = {
  a: number;
  b: number;
  c: number;
};

type RealSolution = {
  discriminant: number;
  kind: "real" | "double" | "complex";
  roots?: [number, number];
  root?: number;
  real?: number;
  imaginary?: number;
  vertex: [number, number];
};

const presets = [
  { label: "Twin lanterns", value: { a: 1, b: -3, c: 2 } },
  { label: "Golden touch", value: { a: 0.85, b: -3.4, c: 3.4 } },
  { label: "Complex halo", value: { a: 1, b: 2, c: 5 } },
  { label: "Falling arch", value: { a: -0.65, b: 2.8, c: 3 } },
  { label: "Wide river", value: { a: 0.35, b: -0.7, c: -4 } },
] satisfies Array<{ label: string; value: Coefficients }>;

const EPSILON = 0.0000001;
const svgWidth = 980;
const svgHeight = 620;

function clean(value: number, places = 3) {
  if (Math.abs(value) < EPSILON) {
    return 0;
  }

  return Number(value.toFixed(places));
}

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

function format(value: number, places = 2) {
  const next = clean(value, places);

  if (Number.isInteger(next)) {
    return next.toString();
  }

  return next.toString();
}

function signed(value: number, places = 2) {
  const next = clean(value, places);

  if (next === 0) {
    return "+ 0";
  }

  return `${next > 0 ? "+" : "-"} ${format(Math.abs(next), places)}`;
}

function coefficient(value: number, variable: string, leading = false) {
  const next = clean(value, 2);

  if (next === 0) {
    return "";
  }

  const sign = next < 0 ? "-" : leading ? "" : "+";
  const magnitude = Math.abs(next);
  const number = magnitude === 1 ? "" : format(magnitude);

  return `${sign}${sign ? " " : ""}${number}${variable}`;
}

function equation({ a, b, c }: Coefficients) {
  const parts = [
    coefficient(a, "x^2", true),
    coefficient(b, "x"),
    c === 0 ? "" : `${c > 0 ? "+ " : "- "}${format(Math.abs(c))}`,
  ].filter(Boolean);

  return `${parts.join(" ")} = 0`;
}

function rootEquation({ a, r1, r2 }: { a: number; r1: number; r2: number }) {
  return {
    a: clean(a, 3),
    b: clean(-a * (r1 + r2), 3),
    c: clean(a * r1 * r2, 3),
  };
}

function evaluate({ a, b, c }: Coefficients, x: number) {
  return a * x * x + b * x + c;
}

function analyze(coefficients: Coefficients): RealSolution {
  const { a, b, c } = coefficients;
  const discriminant = b * b - 4 * a * c;
  const vertexX = -b / (2 * a);
  const vertex: [number, number] = [vertexX, evaluate(coefficients, vertexX)];

  if (discriminant > EPSILON) {
    const spread = Math.sqrt(discriminant);
    const roots = [
      (-b - spread) / (2 * a),
      (-b + spread) / (2 * a),
    ].sort((left, right) => left - right) as [number, number];

    return { discriminant, kind: "real", roots, vertex };
  }

  if (Math.abs(discriminant) <= EPSILON) {
    return { discriminant, kind: "double", root: vertexX, vertex };
  }

  return {
    discriminant,
    imaginary: Math.sqrt(Math.abs(discriminant)) / Math.abs(2 * a),
    kind: "complex",
    real: vertexX,
    vertex,
  };
}

function buildGraph(coefficients: Coefficients, solution: RealSolution) {
  const roots =
    solution.kind === "real"
      ? solution.roots
      : solution.kind === "double"
        ? ([solution.root, solution.root] as [number, number])
        : null;
  const center = roots
    ? (roots[0] + roots[1]) / 2
    : solution.kind === "complex"
      ? solution.real ?? solution.vertex[0]
      : solution.vertex[0];
  const radius = roots ? clamp(Math.abs(roots[1] - roots[0]) * 1.2 + 4, 5, 13) : 8;
  const xMin = center - radius;
  const xMax = center + radius;
  const points: Array<[number, number]> = [];
  const yValues = [0, solution.vertex[1]];

  for (let index = 0; index <= 220; index += 1) {
    const x = xMin + ((xMax - xMin) * index) / 220;
    const y = evaluate(coefficients, x);
    points.push([x, y]);
    yValues.push(y);
  }

  const rawMin = Math.min(...yValues);
  const rawMax = Math.max(...yValues);
  const span = Math.max(rawMax - rawMin, 2);
  const yMin = rawMin - span * 0.2;
  const yMax = rawMax + span * 0.2;
  const xToSvg = (x: number) => ((x - xMin) / (xMax - xMin)) * svgWidth;
  const yToSvg = (y: number) => svgHeight - ((y - yMin) / (yMax - yMin)) * svgHeight;
  const path = points
    .map(([x, y], index) => `${index === 0 ? "M" : "L"} ${xToSvg(x).toFixed(2)} ${yToSvg(y).toFixed(2)}`)
    .join(" ");

  return { path, roots, xMax, xMin, xToSvg, yMax, yMin, yToSvg };
}

function solutionText(solution: RealSolution) {
  if (solution.kind === "real" && solution.roots) {
    return `x = ${format(solution.roots[0])}, ${format(solution.roots[1])}`;
  }

  if (solution.kind === "double") {
    return `x = ${format(solution.root ?? 0)} double root`;
  }

  return `x = ${format(solution.real ?? 0)} +/- ${format(solution.imaginary ?? 0)}i`;
}

function factorText(coefficients: Coefficients, solution: RealSolution) {
  const leading = coefficients.a === 1 ? "" : `${format(coefficients.a)}`;

  if (solution.kind === "real" && solution.roots) {
    return `${leading}(x ${signed(-solution.roots[0])})(x ${signed(-solution.roots[1])})`;
  }

  if (solution.kind === "double") {
    return `${leading}(x ${signed(-(solution.root ?? 0))})^2`;
  }

  return "No real linear factors";
}

function vertexText(coefficients: Coefficients, solution: RealSolution) {
  const [h, k] = solution.vertex;
  return `y = ${format(coefficients.a)}(x ${signed(-h)})^2 ${signed(k)}`;
}

function proofText(coefficients: Coefficients) {
  const p = coefficients.b / coefficients.a;
  const q = coefficients.c / coefficients.a;
  const half = p / 2;
  const radicand = half * half - q;

  return {
    half,
    p,
    q,
    radicand,
    square: `(x ${signed(half)})^2 = ${format(radicand)}`,
    roots:
      radicand >= 0
        ? `x = ${format(-half)} +/- ${format(Math.sqrt(radicand))}`
        : `x = ${format(-half)} +/- ${format(Math.sqrt(Math.abs(radicand)))}i`,
  };
}

function ArtSlider({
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
    <label className="art-slider">
      <span>
        {label}
        <strong>{format(value, 2)}</strong>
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

function SymmetryMural({
  coefficients,
  graph,
  proof,
  solution,
}: {
  coefficients: Coefficients;
  graph: ReturnType<typeof buildGraph>;
  proof: ReturnType<typeof proofText>;
  solution: RealSolution;
}) {
  const vertexX = graph.xToSvg(solution.vertex[0]);
  const vertexY = graph.yToSvg(solution.vertex[1]);
  const zeroY = graph.yMin <= 0 && graph.yMax >= 0 ? graph.yToSvg(0) : svgHeight * 0.72;
  const rootNodes =
    graph.roots?.map((root, index) => ({
      id: `${root}-${index}`,
      label: format(root),
      x: graph.xToSvg(root),
      y: zeroY,
    })) ?? [];
  const haloX = graph.xToSvg(solution.kind === "complex" ? solution.real ?? solution.vertex[0] : solution.vertex[0]);
  const haloSpread = solution.kind === "complex" ? clamp((solution.imaginary ?? 1) * 48, 44, 120) : 72;
  const familyPaths = [-2.4, -1.2, 1.2, 2.4].map((offset) => {
    const points: string[] = [];

    for (let index = 0; index <= 120; index += 1) {
      const x = graph.xMin + ((graph.xMax - graph.xMin) * index) / 120;
      const y = evaluate({ ...coefficients, c: coefficients.c + offset }, x);
      points.push(`${index === 0 ? "M" : "L"} ${graph.xToSvg(x).toFixed(2)} ${graph.yToSvg(y).toFixed(2)}`);
    }

    return { offset, path: points.join(" ") };
  });

  return (
    <svg className="mural-svg" role="img" viewBox={`0 0 ${svgWidth} ${svgHeight}`}>
      <title>Interactive quadratic art mural</title>
      <defs>
        <linearGradient id="curve-gradient" x1="0%" x2="100%" y1="0%" y2="0%">
          <stop offset="0%" stopColor="#2f6fbd" />
          <stop offset="48%" stopColor="#0f7b78" />
          <stop offset="100%" stopColor="#c45d38" />
        </linearGradient>
        <radialGradient id="mural-glow" cx="50%" cy="42%" r="70%">
          <stop offset="0%" stopColor="#ffffff" stopOpacity="0.98" />
          <stop offset="52%" stopColor="#eef6f3" stopOpacity="0.92" />
          <stop offset="100%" stopColor="#17211f" stopOpacity="0.08" />
        </radialGradient>
        <filter id="soft-glow" x="-25%" y="-25%" width="150%" height="150%">
          <feGaussianBlur stdDeviation="9" />
        </filter>
      </defs>

      <rect className="mural-bg" width={svgWidth} height={svgHeight} />
      <circle cx="490" cy="286" fill="url(#mural-glow)" r="330" />

      {Array.from({ length: 13 }, (_, index) => {
        const x = 70 + index * 70;
        return <line className="mural-grid" key={`v-${index}`} x1={x} x2={x} y1="58" y2="560" />;
      })}
      {Array.from({ length: 8 }, (_, index) => {
        const y = 84 + index * 64;
        return <line className="mural-grid" key={`h-${index}`} x1="58" x2="922" y1={y} y2={y} />;
      })}

      <line className="mural-axis" x1="58" x2="922" y1={zeroY} y2={zeroY} />
      {graph.xMin <= 0 && graph.xMax >= 0 ? (
        <line className="mural-axis" x1={graph.xToSvg(0)} x2={graph.xToSvg(0)} y1="58" y2="560" />
      ) : null}
      <line className="symmetry-line" x1={vertexX} x2={vertexX} y1="58" y2="560" />

      {familyPaths.map((family) => (
        <path className="family-curve" d={family.path} key={family.offset} />
      ))}
      <path className="curve-shadow" d={graph.path} />
      <path className="art-curve" d={graph.path} />

      <circle className="vertex-aura" cx={vertexX} cy={vertexY} r="48" />
      <circle className="vertex-node" cx={vertexX} cy={vertexY} r="11" />
      <text className="mural-label" x={vertexX + 18} y={vertexY - 20}>
        vertex
      </text>

      {solution.kind === "complex" ? (
        <g className="complex-halo">
          <ellipse cx={haloX} cy={zeroY} rx={haloSpread} ry={haloSpread * 0.58} />
          <ellipse cx={haloX} cy={zeroY} rx={haloSpread * 0.58} ry={haloSpread} />
          <circle cx={haloX} cy={zeroY - haloSpread * 0.58} r="10" />
          <circle cx={haloX} cy={zeroY + haloSpread * 0.58} r="10" />
          <text className="mural-label" x={haloX} y={zeroY - haloSpread - 18}>
            complex roots
          </text>
        </g>
      ) : (
        rootNodes.map((root) => (
          <g className="root-lantern" key={root.id}>
            <line x1={root.x} x2={root.x} y1={zeroY} y2={560} />
            <circle cx={root.x} cy={root.y} r="17" />
            <text x={root.x} y={root.y - 28}>
              {root.label}
            </text>
          </g>
        ))
      )}

      <g className="mural-formula" transform="translate(64 64)">
        <rect height="108" rx="8" width="330" />
        <text x="22" y="34">Equation</text>
        <text className="formula-large" x="22" y="72">
          {equation(coefficients)}
        </text>
        <text x="22" y="98">D = {format(solution.discriminant, 3)} | {solutionText(solution)}</text>
      </g>

      <g className="mural-proof" transform="translate(626 64)">
        <rect height="138" rx="8" width="292" />
        <text x="20" y="34">Complete the square</text>
        <text className="formula-large" x="20" y="70">
          {proof.square}
        </text>
        <text x="20" y="102">{proof.roots}</text>
        <text x="20" y="126">p = {format(proof.p)} | q = {format(proof.q)}</text>
      </g>
    </svg>
  );
}

function TileSculpture({ proof, solution }: { proof: ReturnType<typeof proofText>; solution: RealSolution }) {
  const stripSize = clamp(Math.abs(proof.half) * 20 + 36, 42, 96);
  const negative = proof.half < 0;
  const radicandPositive = proof.radicand >= 0;

  return (
    <div className="tile-sculpture">
      <div className="sculpture-grid" style={{ "--strip-size": `${stripSize}px` } as CSSProperties}>
        <div className="sculpture-square">
          x<sup>2</sup>
        </div>
        <div className={negative ? "sculpture-strip negative" : "sculpture-strip"}>{format(proof.half)}x</div>
        <div className={negative ? "sculpture-strip bottom negative" : "sculpture-strip bottom"}>
          {format(proof.half)}x
        </div>
        <div className={negative ? "sculpture-corner negative" : "sculpture-corner"}>
          {format(proof.half * proof.half)}
        </div>
      </div>
      <div className={radicandPositive ? "area-jewel positive" : "area-jewel negative"}>
        <Gem aria-hidden="true" size={24} />
        <span>balanced area</span>
        <strong>{format(proof.radicand)}</strong>
      </div>
      <div className="sculpture-caption">
        <strong>{solution.kind === "complex" ? "No real crossing" : "Area becomes side length"}</strong>
        <span>{proof.roots}</span>
      </div>
    </div>
  );
}

function DiscriminantLens({ solution }: { solution: RealSolution }) {
  const mood =
    solution.kind === "real"
      ? "Two visible crossings"
      : solution.kind === "double"
        ? "One perfect touch"
        : "A complex halo";

  return (
    <div className={`discriminant-lens ${solution.kind}`}>
      <Aperture aria-hidden="true" size={26} />
      <span>Discriminant lens</span>
      <strong>{format(solution.discriminant, 3)}</strong>
      <p>{mood}</p>
    </div>
  );
}

function DiscriminantAtlas({
  coefficients,
  solution,
}: {
  coefficients: Coefficients;
  solution: RealSolution;
}) {
  const width = 520;
  const height = 310;
  const bMin = -10;
  const bMax = 10;
  const cMin = -10;
  const cMax = 10;
  const columns = 24;
  const rows = 18;
  const xForB = (b: number) => ((b - bMin) / (bMax - bMin)) * width;
  const yForC = (c: number) => height - ((c - cMin) / (cMax - cMin)) * height;
  const cells = Array.from({ length: columns * rows }, (_, index) => {
    const column = index % columns;
    const row = Math.floor(index / columns);
    const b = bMin + ((column + 0.5) / columns) * (bMax - bMin);
    const c = cMax - ((row + 0.5) / rows) * (cMax - cMin);
    const d = b * b - 4 * coefficients.a * c;

    return {
      className: Math.abs(d) < 0.6 ? "tangent" : d > 0 ? "real" : "complex",
      height: height / rows,
      width: width / columns,
      x: column * (width / columns),
      y: row * (height / rows),
    };
  });
  const boundary = Array.from({ length: 100 }, (_, index) => {
    const b = bMin + (index / 99) * (bMax - bMin);
    const c = (b * b) / (4 * coefficients.a);
    return `${index === 0 ? "M" : "L"} ${xForB(b).toFixed(2)} ${yForC(c).toFixed(2)}`;
  }).join(" ");

  return (
    <section className="atlas-panel" aria-label="Discriminant atlas">
      <div className="atlas-copy">
        <Aperture aria-hidden="true" size={24} />
        <span>parameter atlas</span>
        <strong>D = b^2 - 4ac</strong>
        <p>
          The current point lives in coefficient space. Blue regions have two real roots,
          gold is the tangent boundary, and red is the complex-root region.
        </p>
      </div>
      <svg className="atlas-svg" role="img" viewBox={`0 0 ${width} ${height}`}>
        <title>Discriminant map in b c coefficient space</title>
        {cells.map((cell, index) => (
          <rect
            className={`atlas-cell ${cell.className}`}
            height={cell.height + 0.4}
            key={index}
            width={cell.width + 0.4}
            x={cell.x}
            y={cell.y}
          />
        ))}
        <line className="atlas-axis" x1={xForB(0)} x2={xForB(0)} y1="0" y2={height} />
        <line className="atlas-axis" x1="0" x2={width} y1={yForC(0)} y2={yForC(0)} />
        <path className="atlas-boundary" d={boundary} />
        <circle className={`atlas-point ${solution.kind}`} cx={xForB(coefficients.b)} cy={yForC(coefficients.c)} r="10" />
        <text className="atlas-label" x="18" y="28">c</text>
        <text className="atlas-label" x={width - 28} y={height - 16}>b</text>
      </svg>
    </section>
  );
}

function ComplexPlane({ solution }: { solution: RealSolution }) {
  const width = 520;
  const height = 310;
  const xMin = -8;
  const xMax = 8;
  const yMin = -6;
  const yMax = 6;
  const xForReal = (value: number) => ((value - xMin) / (xMax - xMin)) * width;
  const yForImag = (value: number) => height - ((value - yMin) / (yMax - yMin)) * height;
  const points =
    solution.kind === "complex"
      ? [
          { label: `${format(solution.real ?? 0)} + ${format(solution.imaginary ?? 0)}i`, x: solution.real ?? 0, y: solution.imaginary ?? 0 },
          { label: `${format(solution.real ?? 0)} - ${format(solution.imaginary ?? 0)}i`, x: solution.real ?? 0, y: -(solution.imaginary ?? 0) },
        ]
      : solution.kind === "double"
        ? [{ label: format(solution.root ?? 0), x: solution.root ?? 0, y: 0 }]
        : (solution.roots ?? []).map((root) => ({ label: format(root), x: root, y: 0 }));

  return (
    <section className="complex-plane-panel" aria-label="Complex plane roots">
      <div className="atlas-copy">
        <Gem aria-hidden="true" size={24} />
        <span>root plane</span>
        <strong>{solution.kind === "complex" ? "Conjugate pair" : "Real-axis roots"}</strong>
        <p>
          Real roots sit on the horizontal axis. Complex roots rise into mirrored positions
          above and below it.
        </p>
      </div>
      <svg className="complex-plane-svg" role="img" viewBox={`0 0 ${width} ${height}`}>
        <title>Roots shown on the real and imaginary axes</title>
        <rect className="plane-bg" width={width} height={height} />
        {Array.from({ length: 9 }, (_, index) => {
          const x = xForReal(-8 + index * 2);
          return <line className="plane-grid" key={`x-${index}`} x1={x} x2={x} y1="0" y2={height} />;
        })}
        {Array.from({ length: 7 }, (_, index) => {
          const y = yForImag(-6 + index * 2);
          return <line className="plane-grid" key={`y-${index}`} x1="0" x2={width} y1={y} y2={y} />;
        })}
        <line className="plane-axis" x1="0" x2={width} y1={yForImag(0)} y2={yForImag(0)} />
        <line className="plane-axis" x1={xForReal(0)} x2={xForReal(0)} y1="0" y2={height} />
        {points.map((point) => (
          <g className="plane-root" key={point.label}>
            <line x1={xForReal(point.x)} x2={xForReal(point.x)} y1={yForImag(0)} y2={yForImag(point.y)} />
            <circle cx={xForReal(point.x)} cy={yForImag(point.y)} r="11" />
            <text x={xForReal(point.x)} y={yForImag(point.y) - 18}>
              {point.label}
            </text>
          </g>
        ))}
        <text className="plane-label" x={width - 48} y={yForImag(0) - 10}>real</text>
        <text className="plane-label" x={xForReal(0) + 10} y="24">imaginary</text>
      </svg>
    </section>
  );
}

function FactorLoom({
  coefficients,
  proof,
  solution,
}: {
  coefficients: Coefficients;
  proof: ReturnType<typeof proofText>;
  solution: RealSolution;
}) {
  return (
    <section className="factor-loom" aria-label="Equivalent quadratic forms">
      <div className="loom-row">
        <span>standard</span>
        <strong>{equation(coefficients)}</strong>
      </div>
      <div className="loom-thread" />
      <div className="loom-row">
        <span>factor</span>
        <strong>{factorText(coefficients, solution)}</strong>
      </div>
      <div className="loom-thread" />
      <div className="loom-row">
        <span>vertex</span>
        <strong>{vertexText(coefficients, solution)}</strong>
      </div>
      <div className="loom-thread" />
      <div className="loom-row">
        <span>square</span>
        <strong>{proof.square}</strong>
      </div>
    </section>
  );
}

export function QuadraticArtPolypad() {
  const [coefficients, setCoefficients] = useState<Coefficients>({ a: 1, b: -3, c: 2 });
  const [rootComposer, setRootComposer] = useState({ a: 1, r1: 1, r2: 2 });
  const solution = useMemo(() => analyze(coefficients), [coefficients]);
  const graph = useMemo(() => buildGraph(coefficients, solution), [coefficients, solution]);
  const proof = useMemo(() => proofText(coefficients), [coefficients]);

  const applyCoefficients = (next: Coefficients) => {
    const cleanNext = {
      a: clean(next.a === 0 ? 0.1 : next.a, 3),
      b: clean(next.b, 3),
      c: clean(next.c, 3),
    };
    const nextSolution = analyze(cleanNext);

    setCoefficients(cleanNext);
    if (nextSolution.kind === "real" && nextSolution.roots) {
      setRootComposer({ a: cleanNext.a, r1: clean(nextSolution.roots[0], 2), r2: clean(nextSolution.roots[1], 2) });
    }
    if (nextSolution.kind === "double") {
      setRootComposer({ a: cleanNext.a, r1: clean(nextSolution.root ?? 0, 2), r2: clean(nextSolution.root ?? 0, 2) });
    }
  };

  const setCoefficient = (key: keyof Coefficients, value: number) => {
    applyCoefficients({
      ...coefficients,
      [key]: key === "a" ? clean(value || 0.1, 3) : clean(value, 3),
    });
  };

  const setComposer = (patch: Partial<typeof rootComposer>) => {
    const next = { ...rootComposer, ...patch };
    const cleanNext = {
      a: next.a === 0 ? 0.1 : clean(next.a, 2),
      r1: clean(next.r1, 2),
      r2: clean(next.r2, 2),
    };

    setRootComposer(cleanNext);
    setCoefficients(rootEquation(cleanNext));
  };

  return (
    <main className="art-page">
      <aside className="art-dock" aria-label="Quadratic art controls">
        <div className="art-brand">
          <Sparkles aria-hidden="true" size={24} />
          <div>
            <span>Quadratic Atelier</span>
            <strong>visual proof as art</strong>
          </div>
        </div>

        <div className="art-equation-card">
          <span>living equation</span>
          <strong>{equation(coefficients)}</strong>
        </div>

        <div className="art-control-stack">
          <ArtSlider
            label="a"
            max={2.5}
            min={-2.5}
            onChange={(value) => setCoefficient("a", value === 0 ? 0.1 : value)}
            step={0.05}
            value={coefficients.a}
          />
          <ArtSlider
            label="b"
            max={10}
            min={-10}
            onChange={(value) => setCoefficient("b", value)}
            step={0.1}
            value={coefficients.b}
          />
          <ArtSlider
            label="c"
            max={10}
            min={-10}
            onChange={(value) => setCoefficient("c", value)}
            step={0.1}
            value={coefficients.c}
          />
        </div>

        <div className="art-presets">
          {presets.map((preset) => (
            <button key={preset.label} onClick={() => applyCoefficients(preset.value)} type="button">
              {preset.label}
            </button>
          ))}
        </div>

        <div className="root-composer">
          <span>compose from roots</span>
          <ArtSlider
            label="r1"
            max={6}
            min={-6}
            onChange={(value) => setComposer({ r1: value })}
            step={0.1}
            value={rootComposer.r1}
          />
          <ArtSlider
            label="r2"
            max={6}
            min={-6}
            onChange={(value) => setComposer({ r2: value })}
            step={0.1}
            value={rootComposer.r2}
          />
          <ArtSlider
            label="scale"
            max={2.5}
            min={-2.5}
            onChange={(value) => setComposer({ a: value === 0 ? 0.1 : value })}
            step={0.05}
            value={rootComposer.a}
          />
        </div>

        <button
          className="art-reset"
          onClick={() => applyCoefficients({ a: 1, b: -3, c: 2 })}
          type="button"
        >
          <RotateCcw aria-hidden="true" size={18} />
          Reset composition
        </button>

        <nav className="art-links" aria-label="Other quadratic pages">
          <Link href="/">Guided activity</Link>
          <Link href="/studio">Freeform studio</Link>
          <Link href="/fractal">Nature fractal</Link>
          <Link href="/amplify">Submission piece</Link>
        </nav>
      </aside>

      <section className="art-gallery" aria-labelledby="art-title">
        <header className="art-gallery-header">
          <div>
            <p className="eyebrow">polypad art mode</p>
            <h1 id="art-title">A Quadratic, Seen All At Once</h1>
          </div>
          <div className="gallery-meta">
            <GalleryHorizontalEnd aria-hidden="true" size={21} />
            <span>Move a coefficient. The whole proof changes.</span>
          </div>
        </header>

        <section className="mural-stage" aria-label="Quadratic mural">
          <SymmetryMural coefficients={coefficients} graph={graph} proof={proof} solution={solution} />
        </section>

        <section className="art-lab-grid">
          <DiscriminantAtlas coefficients={coefficients} solution={solution} />
          <ComplexPlane solution={solution} />
          <FactorLoom coefficients={coefficients} proof={proof} solution={solution} />
        </section>

        <section className="art-insight-grid">
          <DiscriminantLens solution={solution} />
          <TileSculpture proof={proof} solution={solution} />
          <div className="art-explain-panel">
            <BadgeInfo aria-hidden="true" size={24} />
            <span>Why this is a polypad</span>
            <strong>Every visual object is tied to the same equation.</strong>
            <p>
              The curve shows roots and vertex, the sculpture shows completing the square,
              and the discriminant lens explains whether the solutions appear on the real
              axis or as a complex pair.
            </p>
          </div>
          <div className="art-explain-panel dark">
            <Blend aria-hidden="true" size={24} />
            <span>Current solution</span>
            <strong>{solutionText(solution)}</strong>
            <p>{proof.square}</p>
          </div>
        </section>
      </section>
    </main>
  );
}
