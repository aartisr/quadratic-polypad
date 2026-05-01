"use client";

import {
  Calculator,
  Focus,
  MousePointer2,
  RotateCcw,
  Shuffle,
  SlidersHorizontal,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import { PointerEvent, useMemo, useRef, useState } from "react";

type Coefficients = {
  a: number;
  b: number;
  c: number;
};

type Solution =
  | {
      kind: "real";
      discriminant: number;
      roots: [number, number];
      vertex: [number, number];
    }
  | {
      kind: "double";
      discriminant: number;
      root: number;
      vertex: [number, number];
    }
  | {
      kind: "complex";
      discriminant: number;
      real: number;
      imaginary: number;
      vertex: [number, number];
    }
  | {
      kind: "linear";
      root: number;
    }
  | {
      kind: "constant";
    };

type GraphData = {
  xMin: number;
  xMax: number;
  yMin: number;
  yMax: number;
  xTicks: number[];
  yTicks: number[];
  path: string;
  xToSvg: (value: number) => number;
  yToSvg: (value: number) => number;
};

type NormalizedSquare = {
  p: number;
  q: number;
  half: number;
  radicand: number;
};

const EPSILON = 0.0000001;
const SVG_WIDTH = 1000;
const SVG_HEIGHT = 540;

const coefficientControls = [
  {
    key: "a",
    label: "a",
    min: -3,
    max: 3,
    step: 0.1,
    swatch: "var(--coef-a)",
  },
  {
    key: "b",
    label: "b",
    min: -12,
    max: 12,
    step: 0.1,
    swatch: "var(--coef-b)",
  },
  {
    key: "c",
    label: "c",
    min: -12,
    max: 12,
    step: 0.1,
    swatch: "var(--coef-c)",
  },
] as const;

const presets = [
  { label: "Two roots", value: { a: 1, b: -3, c: 2 } },
  { label: "Tangent", value: { a: 1, b: -4, c: 4 } },
  { label: "Complex", value: { a: 1, b: 2, c: 5 } },
  { label: "Opens down", value: { a: -0.7, b: 2.4, c: 3 } },
] satisfies Array<{ label: string; value: Coefficients }>;

function evaluate({ a, b, c }: Coefficients, x: number) {
  return a * x * x + b * x + c;
}

function clean(value: number, places = 3) {
  if (Math.abs(value) < EPSILON) {
    return 0;
  }

  return Number(value.toFixed(places));
}

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

function formatNumber(value: number, places = 2) {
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

  return `${next > 0 ? "+" : "-"} ${formatNumber(Math.abs(next), places)}`;
}

function formatCoefficient(value: number, variable: string, leading = false) {
  const next = clean(value, 2);

  if (next === 0) {
    return "";
  }

  const sign = next < 0 ? "-" : leading ? "" : "+";
  const magnitude = Math.abs(next);
  const coefficient = magnitude === 1 ? "" : formatNumber(magnitude);

  return `${sign}${sign ? " " : ""}${coefficient}${variable}`;
}

function formatPolynomial({ a, b, c }: Coefficients) {
  const parts = [
    formatCoefficient(a, "x^2", true),
    formatCoefficient(b, "x"),
    c === 0 ? "" : `${c > 0 ? "+ " : "- "}${formatNumber(Math.abs(c))}`,
  ].filter(Boolean);

  return `${parts.join(" ")} = 0`;
}

function formatMonic(p: number, q: number) {
  const xTerm = formatCoefficient(p, "x");
  const constant = q === 0 ? "" : `${q > 0 ? "+ " : "- "}${formatNumber(Math.abs(q))}`;
  return `x^2 ${xTerm} ${constant} = 0`.replace(/\s+/g, " ").trim();
}

function analyze(coefficients: Coefficients): Solution {
  const { a, b, c } = coefficients;

  if (Math.abs(a) < EPSILON) {
    if (Math.abs(b) < EPSILON) {
      return { kind: "constant" };
    }

    return { kind: "linear", root: -c / b };
  }

  const discriminant = b * b - 4 * a * c;
  const vertexX = -b / (2 * a);
  const vertex: [number, number] = [vertexX, evaluate(coefficients, vertexX)];

  if (discriminant > EPSILON) {
    const spread = Math.sqrt(discriminant);
    const roots = [
      (-b - spread) / (2 * a),
      (-b + spread) / (2 * a),
    ].sort((left, right) => left - right) as [number, number];

    return { kind: "real", discriminant, roots, vertex };
  }

  if (Math.abs(discriminant) <= EPSILON) {
    return { kind: "double", discriminant, root: vertexX, vertex };
  }

  return {
    kind: "complex",
    discriminant,
    real: vertexX,
    imaginary: Math.sqrt(Math.abs(discriminant)) / Math.abs(2 * a),
    vertex,
  };
}

function niceStep(rawStep: number) {
  const exponent = Math.floor(Math.log10(rawStep));
  const magnitude = 10 ** exponent;
  const normalized = rawStep / magnitude;

  if (normalized <= 1) {
    return magnitude;
  }

  if (normalized <= 2) {
    return 2 * magnitude;
  }

  if (normalized <= 5) {
    return 5 * magnitude;
  }

  return 10 * magnitude;
}

function buildTicks(min: number, max: number, target = 8) {
  const span = Math.max(max - min, EPSILON);
  const step = niceStep(span / target);
  const ticks: number[] = [];
  let cursor = Math.ceil(min / step) * step;

  while (cursor <= max + EPSILON) {
    ticks.push(clean(cursor, 4));
    cursor += step;
  }

  return ticks;
}

function buildGraph(
  coefficients: Coefficients,
  solution: Solution,
  centerX: number,
  radius: number,
): GraphData {
  const xMin = centerX - radius;
  const xMax = centerX + radius;
  const samples = 180;
  const yValues: number[] = [0];
  const pathPoints: Array<[number, number]> = [];

  for (let index = 0; index <= samples; index += 1) {
    const x = xMin + ((xMax - xMin) * index) / samples;
    const y = evaluate(coefficients, x);
    yValues.push(y);
    pathPoints.push([x, y]);
  }

  if ("vertex" in solution) {
    yValues.push(solution.vertex[1]);
  }

  const rawYMin = Math.min(...yValues);
  const rawYMax = Math.max(...yValues);
  const ySpan = Math.max(rawYMax - rawYMin, 2);
  const yMin = rawYMin - ySpan * 0.16;
  const yMax = rawYMax + ySpan * 0.16;

  const xToSvg = (value: number) =>
    ((value - xMin) / (xMax - xMin)) * SVG_WIDTH;
  const yToSvg = (value: number) =>
    SVG_HEIGHT - ((value - yMin) / (yMax - yMin)) * SVG_HEIGHT;

  const path = pathPoints
    .map(([x, y], index) => {
      const command = index === 0 ? "M" : "L";
      return `${command} ${xToSvg(x).toFixed(2)} ${yToSvg(y).toFixed(2)}`;
    })
    .join(" ");

  return {
    xMin,
    xMax,
    yMin,
    yMax,
    xTicks: buildTicks(xMin, xMax, 10),
    yTicks: buildTicks(yMin, yMax, 7),
    path,
    xToSvg,
    yToSvg,
  };
}

function getRoots(solution: Solution) {
  if (solution.kind === "real") {
    return solution.roots;
  }

  if (solution.kind === "double") {
    return [solution.root, solution.root] as [number, number];
  }

  return null;
}

function getNormalizedSquare({ a, b, c }: Coefficients): NormalizedSquare | null {
  if (Math.abs(a) < EPSILON) {
    return null;
  }

  const p = b / a;
  const q = c / a;
  const half = p / 2;

  return {
    p,
    q,
    half,
    radicand: half * half - q,
  };
}

function describeSolution(solution: Solution) {
  if (solution.kind === "real") {
    return `x = ${formatNumber(solution.roots[0])}, ${formatNumber(solution.roots[1])}`;
  }

  if (solution.kind === "double") {
    return `x = ${formatNumber(solution.root)} double root`;
  }

  if (solution.kind === "complex") {
    return `x = ${formatNumber(solution.real)} +/- ${formatNumber(solution.imaginary)}i`;
  }

  if (solution.kind === "linear") {
    return `x = ${formatNumber(solution.root)}`;
  }

  return "No variable term";
}

function buildProofSteps(square: NormalizedSquare | null) {
  if (!square) {
    return [
      {
        label: "Line",
        equation: "a = 0",
        detail: "The canvas is showing a linear equation.",
      },
    ];
  }

  const rootCenter = -square.half;
  const rootSpread = Math.sqrt(Math.abs(square.radicand));
  const rootText =
    square.radicand >= 0
      ? `x = ${formatNumber(rootCenter)} +/- ${formatNumber(rootSpread)}`
      : `x = ${formatNumber(rootCenter)} +/- ${formatNumber(rootSpread)}i`;

  return [
    {
      label: "Normalize",
      equation: formatMonic(square.p, square.q),
      detail: "All visual tiles use the monic form.",
    },
    {
      label: "Balance",
      equation: `x^2 ${formatCoefficient(square.p, "x")} = ${formatNumber(-square.q)}`.replace(
        /\s+/g,
        " ",
      ),
      detail: "The constant moves to the opposite side.",
    },
    {
      label: "Square",
      equation: `(x ${signed(square.half)})^2 = ${formatNumber(square.radicand)}`,
      detail: "The missing corner is added to both sides.",
    },
    {
      label: "Roots",
      equation: rootText,
      detail: "The square side length gives both solutions.",
    },
  ];
}

function AlgebraSquare({ square }: { square: NormalizedSquare | null }) {
  if (!square) {
    return (
      <div className="square-empty">
        <Calculator aria-hidden="true" size={28} />
        <span>a = 0</span>
      </div>
    );
  }

  const strip = square.half === 0 ? 16 : clamp(Math.abs(square.half) * 26, 18, 88);
  const base = 104;
  const x = 96;
  const y = 42;
  const sideClass = square.half < 0 ? "negative" : "positive";
  const cornerLabel = `(${formatNumber(square.half)})^2`;

  return (
    <svg className="square-svg" viewBox="0 0 430 285" role="img">
      <title>Completing the square tile model</title>
      <defs>
        <pattern id="negative-stripes" width="8" height="8" patternUnits="userSpaceOnUse">
          <path d="M-2 8 L8 -2 M2 10 L10 2" stroke="rgba(129, 31, 43, 0.35)" strokeWidth="2" />
        </pattern>
      </defs>

      <rect className="tile x-square" x={x} y={y} width={base} height={base} />
      <rect
        className={`tile x-strip ${sideClass}`}
        x={x + base}
        y={y}
        width={strip}
        height={base}
      />
      <rect
        className={`tile x-strip ${sideClass}`}
        x={x}
        y={y + base}
        width={base}
        height={strip}
      />
      <rect
        className={`tile corner ${sideClass}`}
        x={x + base}
        y={y + base}
        width={strip}
        height={strip}
      />
      {square.half < 0 ? (
        <>
          <rect x={x + base} y={y} width={strip} height={base} fill="url(#negative-stripes)" />
          <rect x={x} y={y + base} width={base} height={strip} fill="url(#negative-stripes)" />
          <rect
            x={x + base}
            y={y + base}
            width={strip}
            height={strip}
            fill="url(#negative-stripes)"
          />
        </>
      ) : null}

      <text className="tile-label large" x={x + base / 2} y={y + base / 2 + 6}>
        x^2
      </text>
      <text className="tile-label" x={x + base + strip / 2} y={y + base / 2 + 5}>
        {formatNumber(square.half)}x
      </text>
      <text className="tile-label" x={x + base / 2} y={y + base + strip / 2 + 5}>
        {formatNumber(square.half)}x
      </text>
      <text className="tile-label small" x={x + base + strip / 2} y={y + base + strip / 2 + 4}>
        {cornerLabel}
      </text>

      <line className="dimension-line" x1={x} x2={x + base + strip} y1={228} y2={228} />
      <path className="dimension-cap" d={`M ${x} 220 L ${x} 236 M ${x + base + strip} 220 L ${x + base + strip} 236`} />
      <text className="dimension-text" x={x + (base + strip) / 2} y={258}>
        side = x {signed(square.half)}
      </text>

      <g className={square.radicand >= 0 ? "area-pill positive" : "area-pill negative"}>
        <rect x="268" y="54" width="124" height="54" rx="8" />
        <text x="330" y="77">
          area
        </text>
        <text x="330" y="96">
          {formatNumber(square.radicand)}
        </text>
      </g>
    </svg>
  );
}

export function QuadraticPolypad() {
  const [coefficients, setCoefficients] = useState<Coefficients>({
    a: 1,
    b: -3,
    c: 2,
  });
  const [centerX, setCenterX] = useState(0);
  const [radius, setRadius] = useState(6);
  const [activeStep, setActiveStep] = useState(2);
  const [draggedRoot, setDraggedRoot] = useState<0 | 1 | null>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);

  const solution = useMemo(() => analyze(coefficients), [coefficients]);
  const square = useMemo(() => getNormalizedSquare(coefficients), [coefficients]);
  const proofSteps = useMemo(() => buildProofSteps(square), [square]);
  const graph = useMemo(
    () => buildGraph(coefficients, solution, centerX, radius),
    [coefficients, solution, centerX, radius],
  );
  const roots = getRoots(solution);

  const updateCoefficient = (key: keyof Coefficients, value: number) => {
    setCoefficients((current) => ({
      ...current,
      [key]: clean(value, 3),
    }));
  };

  const fitGraph = () => {
    if (solution.kind === "real") {
      const [left, right] = solution.roots;
      setCenterX(clean((left + right) / 2, 3));
      setRadius(clamp(Math.abs(right - left) * 0.75 + 2.5, 3, 14));
      return;
    }

    if ("vertex" in solution) {
      setCenterX(clean(solution.vertex[0], 3));
      setRadius(6);
      return;
    }

    if (solution.kind === "linear") {
      setCenterX(clean(solution.root, 3));
      setRadius(6);
    }
  };

  const randomize = () => {
    const possibleA = [-1.5, -1, -0.5, 0.5, 1, 1.5];
    const a = possibleA[Math.floor(Math.random() * possibleA.length)];
    const rootA = clean(Math.random() * 10 - 5, 1);
    const rootB = clean(Math.random() * 10 - 5, 1);

    setCoefficients({
      a,
      b: clean(-a * (rootA + rootB), 3),
      c: clean(a * rootA * rootB, 3),
    });
  };

  const pointerToGraphX = (event: PointerEvent<SVGSVGElement>) => {
    const rect = svgRef.current?.getBoundingClientRect();

    if (!rect) {
      return 0;
    }

    const relativeX = clamp((event.clientX - rect.left) / rect.width, 0, 1);
    return graph.xMin + relativeX * (graph.xMax - graph.xMin);
  };

  const handleGraphPointerMove = (event: PointerEvent<SVGSVGElement>) => {
    if (draggedRoot === null || !roots || Math.abs(coefficients.a) < EPSILON) {
      return;
    }

    const nextRoot = clean(pointerToGraphX(event), 2);
    const otherRoot = roots[draggedRoot === 0 ? 1 : 0];
    const nextRoots =
      draggedRoot === 0
        ? ([nextRoot, otherRoot] as [number, number])
        : ([otherRoot, nextRoot] as [number, number]);

    setCoefficients((current) => ({
      a: current.a,
      b: clean(-current.a * (nextRoots[0] + nextRoots[1]), 3),
      c: clean(current.a * nextRoots[0] * nextRoots[1], 3),
    }));
  };

  const startDraggingRoot = (event: PointerEvent<SVGCircleElement>, index: 0 | 1) => {
    event.preventDefault();
    setDraggedRoot(index);
    svgRef.current?.setPointerCapture(event.pointerId);
  };

  const stopDraggingRoot = (event: PointerEvent<SVGSVGElement>) => {
    if (draggedRoot !== null) {
      svgRef.current?.releasePointerCapture(event.pointerId);
    }

    setDraggedRoot(null);
  };

  const activeProofStep = proofSteps[Math.min(activeStep, proofSteps.length - 1)];

  return (
    <main className="polypad-page">
      <section className="app-header" aria-labelledby="app-title">
        <div>
          <p className="eyebrow">Interactive Math Polypad</p>
          <h1 id="app-title">Quadratic Solver Studio</h1>
        </div>
        <div className="header-equation" aria-label="Current equation">
          {formatPolynomial(coefficients)}
        </div>
      </section>

      <section className="studio-grid">
        <aside className="panel controls-panel" aria-label="Equation controls">
          <div className="panel-title">
            <SlidersHorizontal aria-hidden="true" size={20} />
            <span>Coefficients</span>
          </div>

          <div className="control-stack">
            {coefficientControls.map((control) => {
              const value = coefficients[control.key];

              return (
                <label className="coefficient-control" key={control.key}>
                  <span className="control-heading">
                    <span className="swatch" style={{ background: control.swatch }} />
                    <span>{control.label}</span>
                    <strong>{formatNumber(value, 3)}</strong>
                  </span>
                  <input
                    aria-label={`${control.label} coefficient`}
                    max={control.max}
                    min={control.min}
                    onChange={(event) =>
                      updateCoefficient(control.key, Number(event.target.value))
                    }
                    step={control.step}
                    type="range"
                    value={clamp(value, control.min, control.max)}
                  />
                  <input
                    aria-label={`${control.label} numeric value`}
                    className="number-input"
                    onChange={(event) =>
                      updateCoefficient(control.key, Number(event.target.value))
                    }
                    step={control.step}
                    type="number"
                    value={value}
                  />
                </label>
              );
            })}
          </div>

          <div className="preset-grid">
            {presets.map((preset) => (
              <button
                className="preset-button"
                key={preset.label}
                onClick={() => setCoefficients(preset.value)}
                type="button"
              >
                {preset.label}
              </button>
            ))}
          </div>

          <div className="icon-row">
            <button aria-label="Random real-root equation" onClick={randomize} title="Random real-root equation" type="button">
              <Shuffle aria-hidden="true" size={18} />
            </button>
            <button aria-label="Fit graph to roots" onClick={fitGraph} title="Fit graph to roots" type="button">
              <Focus aria-hidden="true" size={18} />
            </button>
            <button aria-label="Reset equation" onClick={() => setCoefficients({ a: 1, b: -3, c: 2 })} title="Reset equation" type="button">
              <RotateCcw aria-hidden="true" size={18} />
            </button>
          </div>

          <div className="metric-stack" aria-label="Solution metrics">
            <div className="metric-card">
              <span>D</span>
              <strong>
                {"discriminant" in solution
                  ? formatNumber(solution.discriminant, 3)
                  : "n/a"}
              </strong>
            </div>
            <div className="metric-card">
              <span>Roots</span>
              <strong>{describeSolution(solution)}</strong>
            </div>
            <div className="metric-card">
              <span>Vertex</span>
              <strong>
                {"vertex" in solution
                  ? `(${formatNumber(solution.vertex[0])}, ${formatNumber(solution.vertex[1])})`
                  : "n/a"}
              </strong>
            </div>
          </div>
        </aside>

        <section className="graph-panel" aria-label="Graph and root workspace">
          <div className="graph-toolbar">
            <div className="panel-title">
              <Calculator aria-hidden="true" size={20} />
              <span>Parabola</span>
            </div>
            <div className="graph-actions">
              <button aria-label="Zoom in" onClick={() => setRadius((current) => clamp(current * 0.72, 2, 18))} title="Zoom in" type="button">
                <ZoomIn aria-hidden="true" size={18} />
              </button>
              <button aria-label="Zoom out" onClick={() => setRadius((current) => clamp(current * 1.28, 2, 18))} title="Zoom out" type="button">
                <ZoomOut aria-hidden="true" size={18} />
              </button>
              <button aria-label="Fit graph" onClick={fitGraph} title="Fit graph" type="button">
                <Focus aria-hidden="true" size={18} />
              </button>
            </div>
          </div>

          <svg
            className="graph-svg"
            onPointerLeave={stopDraggingRoot}
            onPointerMove={handleGraphPointerMove}
            onPointerUp={stopDraggingRoot}
            ref={svgRef}
            role="img"
            viewBox={`0 0 ${SVG_WIDTH} ${SVG_HEIGHT}`}
          >
            <title>Quadratic graph with roots and vertex</title>
            <rect className="graph-bg" width={SVG_WIDTH} height={SVG_HEIGHT} />

            {graph.xTicks.map((tick) => (
              <g key={`x-${tick}`}>
                <line
                  className="grid-line"
                  x1={graph.xToSvg(tick)}
                  x2={graph.xToSvg(tick)}
                  y1={0}
                  y2={SVG_HEIGHT}
                />
                <text className="tick-label x" x={graph.xToSvg(tick)} y={SVG_HEIGHT - 16}>
                  {formatNumber(tick)}
                </text>
              </g>
            ))}

            {graph.yTicks.map((tick) => (
              <g key={`y-${tick}`}>
                <line
                  className="grid-line"
                  x1={0}
                  x2={SVG_WIDTH}
                  y1={graph.yToSvg(tick)}
                  y2={graph.yToSvg(tick)}
                />
                <text className="tick-label y" x={16} y={graph.yToSvg(tick) - 6}>
                  {formatNumber(tick)}
                </text>
              </g>
            ))}

            {graph.yMin <= 0 && graph.yMax >= 0 ? (
              <line
                className="axis-line"
                x1={0}
                x2={SVG_WIDTH}
                y1={graph.yToSvg(0)}
                y2={graph.yToSvg(0)}
              />
            ) : null}
            {graph.xMin <= 0 && graph.xMax >= 0 ? (
              <line
                className="axis-line"
                x1={graph.xToSvg(0)}
                x2={graph.xToSvg(0)}
                y1={0}
                y2={SVG_HEIGHT}
              />
            ) : null}

            <path className="parabola-path" d={graph.path} />

            {"vertex" in solution ? (
              <g className="vertex-marker">
                <circle
                  cx={graph.xToSvg(solution.vertex[0])}
                  cy={graph.yToSvg(solution.vertex[1])}
                  r="8"
                />
                <text x={graph.xToSvg(solution.vertex[0]) + 14} y={graph.yToSvg(solution.vertex[1]) - 14}>
                  V
                </text>
              </g>
            ) : null}

            {roots?.map((root, index) => (
              <g className="root-marker" key={`${root}-${index}`}>
                <line
                  className="root-guide"
                  x1={graph.xToSvg(root)}
                  x2={graph.xToSvg(root)}
                  y1={graph.yToSvg(0)}
                  y2={SVG_HEIGHT}
                />
                <circle
                  aria-label={`Root ${index + 1}`}
                  cx={graph.xToSvg(root)}
                  cy={graph.yToSvg(0)}
                  onPointerDown={(event) => startDraggingRoot(event, index as 0 | 1)}
                  r={draggedRoot === index ? 16 : 12}
                  role="button"
                  tabIndex={0}
                />
                <text x={graph.xToSvg(root)} y={graph.yToSvg(0) - 24}>
                  {formatNumber(root)}
                </text>
              </g>
            ))}
          </svg>

          <div className="graph-status">
            <span>
              <MousePointer2 aria-hidden="true" size={16} />
              {roots ? "Root handles active" : "No real x-intercepts"}
            </span>
            <span>
              window x: {formatNumber(graph.xMin)} to {formatNumber(graph.xMax)}
            </span>
          </div>
        </section>

        <aside className="panel square-panel" aria-label="Completing the square">
          <div className="panel-title">
            <Calculator aria-hidden="true" size={20} />
            <span>Complete Square</span>
          </div>

          <AlgebraSquare square={square} />

          <div className="proof-tabs" role="tablist" aria-label="Algebra steps">
            {proofSteps.map((step, index) => (
              <button
                aria-selected={activeProofStep.label === step.label}
                className={activeProofStep.label === step.label ? "active" : ""}
                key={step.label}
                onClick={() => setActiveStep(index)}
                role="tab"
                type="button"
              >
                {index + 1}
              </button>
            ))}
          </div>

          <div className="proof-card">
            <span>{activeProofStep.label}</span>
            <strong>{activeProofStep.equation}</strong>
            <p>{activeProofStep.detail}</p>
          </div>

          {square ? (
            <div className="square-summary">
              <div>
                <span>p = b / a</span>
                <strong>{formatNumber(square.p, 3)}</strong>
              </div>
              <div>
                <span>q = c / a</span>
                <strong>{formatNumber(square.q, 3)}</strong>
              </div>
              <div>
                <span>(p / 2)^2 - q</span>
                <strong>{formatNumber(square.radicand, 3)}</strong>
              </div>
            </div>
          ) : null}
        </aside>
      </section>
    </main>
  );
}
