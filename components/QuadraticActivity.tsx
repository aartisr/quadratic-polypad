"use client";

import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Circle,
  Lightbulb,
  MousePointer2,
  RotateCcw,
  Sparkles,
} from "lucide-react";
import Link from "next/link";
import type {
  CSSProperties,
  Dispatch,
  PointerEvent as ReactPointerEvent,
  SetStateAction,
} from "react";
import { useMemo, useRef, useState } from "react";

type TileCounts = {
  xSquare: number;
  xTile: number;
  unit: number;
};

type ScreenMeta = {
  number: number;
  title: string;
  shortTitle: string;
  equation?: string;
  intent: string;
};

type DragKind = "xSquare" | "xTile" | "unit";

type DragTile = {
  id: string;
  kind: DragKind;
  label: string;
  x: number;
  y: number;
  targetId?: string;
};

type DragTarget = {
  id: string;
  kind: DragKind;
  label: string;
  orientation?: "horizontal" | "vertical";
  x: number;
  y: number;
};

const screens: ScreenMeta[] = [
  {
    number: 1,
    title: "Welcome & Framing",
    shortTitle: "Welcome",
    intent: "Use shapes first, then connect the picture to equations.",
  },
  {
    number: 2,
    title: "Build the Quadratic",
    shortTitle: "Build",
    equation: "x^2 + 6x + 8 = 0",
    intent: "Represent the expression with one x-square, six x-tiles, and eight unit tiles.",
  },
  {
    number: 3,
    title: "Organize into a Rectangle",
    shortTitle: "Arrange",
    equation: "x^2 + 6x + 8 = 0",
    intent: "Rearrange the same tiles until they form one complete rectangle.",
  },
  {
    number: 4,
    title: "Identify Side Lengths",
    shortTitle: "Sides",
    equation: "x^2 + 6x + 8 = 0",
    intent: "Read the horizontal and vertical side lengths from the rectangle.",
  },
  {
    number: 5,
    title: "Algebraic Connection",
    shortTitle: "Factor",
    equation: "x^2 + 6x + 8 = 0",
    intent: "Turn the rectangle area into a factored expression.",
  },
  {
    number: 6,
    title: "Solving the Equation",
    shortTitle: "Solve",
    equation: "(x + 2)(x + 4) = 0",
    intent: "Use zero product reasoning to find both roots.",
  },
  {
    number: 7,
    title: "Check Solutions",
    shortTitle: "Check",
    equation: "x^2 + 6x + 8 = 0",
    intent: "Substitute each root and watch positive and negative tiles cancel to zero.",
  },
  {
    number: 8,
    title: "Repeat with Less Scaffolding",
    shortTitle: "Repeat",
    equation: "x^2 + 6x + 5 = 0",
    intent: "Build, arrange, factor, and solve a new quadratic more independently.",
  },
  {
    number: 9,
    title: "Completing the Square",
    shortTitle: "Square",
    equation: "x^2 + 6x + 2 = 0",
    intent: "See why missing units are added when a quadratic does not form a rectangle directly.",
  },
  {
    number: 10,
    title: "Reflection",
    shortTitle: "Reflect",
    intent: "Explain how the visuals changed the way the quadratic made sense.",
  },
];

const sideOptions = ["x + 1", "x + 2", "x + 3", "x + 4", "x + 5", "x + 6"];
const factorChoices = [
  "x^2 + 6x + 8 = (x + 1)(x + 8)",
  "x^2 + 6x + 8 = (x + 2)(x + 4)",
  "x^2 + 6x + 8 = (x + 3)(x + 3)",
];
const repeatChoices = [
  "(x + 1)(x + 5), so x = -1 and x = -5",
  "(x + 2)(x + 4), so x = -2 and x = -4",
  "(x - 1)(x - 5), so x = 1 and x = 5",
];

const boardWidth = 680;
const boardHeight = 430;
const snapDistance = 72;

const arrangementTargets: DragTarget[] = [
  { id: "square", kind: "xSquare", label: "x squared slot", x: 248, y: 74 },
  ...Array.from({ length: 4 }, (_, index) => ({
    id: `right-x-${index}`,
    kind: "xTile" as const,
    label: `right edge x-tile slot ${index + 1}`,
    orientation: "vertical" as const,
    x: 374 + index * 44,
    y: 74,
  })),
  ...Array.from({ length: 2 }, (_, index) => ({
    id: `bottom-x-${index}`,
    kind: "xTile" as const,
    label: `bottom edge x-tile slot ${index + 1}`,
    orientation: "horizontal" as const,
    x: 248,
    y: 196 + index * 44,
  })),
  ...Array.from({ length: 8 }, (_, index) => ({
    id: `unit-${index}`,
    kind: "unit" as const,
    label: `unit slot ${index + 1}`,
    x: 374 + (index % 4) * 44,
    y: 196 + Math.floor(index / 4) * 44,
  })),
];

function createArrangementTiles(): DragTile[] {
  return [
    { id: "drag-square", kind: "xSquare", label: "x squared tile", x: 28, y: 34 },
    ...Array.from({ length: 6 }, (_, index) => ({
      id: `drag-x-${index}`,
      kind: "xTile" as const,
      label: `x tile ${index + 1}`,
      x: index < 3 ? 28 : 154,
      y: 180 + (index % 3) * 50,
    })),
    ...Array.from({ length: 8 }, (_, index) => ({
      id: `drag-unit-${index}`,
      kind: "unit" as const,
      label: `unit tile ${index + 1}`,
      x: 28 + (index % 4) * 46,
      y: 334 + Math.floor(index / 4) * 46,
    })),
  ];
}

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

function isCorrectTileBuild(counts: TileCounts) {
  return counts.xSquare === 1 && counts.xTile === 6 && counts.unit === 8;
}

function includesBothRoots(rootA: string, rootB: string, left: number, right: number) {
  const guesses = [Number(rootA), Number(rootB)].sort((a, b) => a - b);
  return guesses[0] === Math.min(left, right) && guesses[1] === Math.max(left, right);
}

function getTarget(targetId?: string) {
  return arrangementTargets.find((target) => target.id === targetId);
}

function getTileSize(kind: DragKind, targetId?: string) {
  const target = getTarget(targetId);

  if (kind === "xSquare") {
    return { width: 118, height: 118 };
  }

  if (kind === "unit") {
    return { width: 40, height: 40 };
  }

  if (target?.orientation === "vertical") {
    return { width: 40, height: 118 };
  }

  return { width: 118, height: 40 };
}

function getTargetSize(target: DragTarget) {
  if (target.kind === "xSquare") {
    return { width: 118, height: 118 };
  }

  if (target.kind === "unit") {
    return { width: 40, height: 40 };
  }

  return target.orientation === "vertical"
    ? { width: 40, height: 118 }
    : { width: 118, height: 40 };
}

function StatusPill({ complete }: { complete: boolean }) {
  return (
    <span className={complete ? "activity-status complete" : "activity-status"}>
      {complete ? <CheckCircle2 aria-hidden="true" size={16} /> : <Circle aria-hidden="true" size={16} />}
      {complete ? "Complete" : "In progress"}
    </span>
  );
}

function TilePile({ counts }: { counts: TileCounts }) {
  return (
    <div className="tile-pile" aria-label="Algebra tile model">
      <div className="tile-group x-square-group">
        {Array.from({ length: counts.xSquare }, (_, index) => (
          <div className="algebra-tile x-square-tile" key={`x-square-${index}`}>
            x<sup>2</sup>
          </div>
        ))}
      </div>
      <div className="tile-group x-tile-group">
        {Array.from({ length: counts.xTile }, (_, index) => (
          <div className="algebra-tile x-tile" key={`x-tile-${index}`}>
            x
          </div>
        ))}
      </div>
      <div className="tile-group unit-tile-group">
        {Array.from({ length: counts.unit }, (_, index) => (
          <div className="algebra-tile unit-tile" key={`unit-${index}`}>
            1
          </div>
        ))}
      </div>
    </div>
  );
}

function TileCounter({
  label,
  value,
  max,
  onChange,
}: {
  label: string;
  value: number;
  max: number;
  onChange: (value: number) => void;
}) {
  return (
    <div className="tile-counter">
      <span>{label}</span>
      <div className="counter-actions">
        <button
          aria-label={`Decrease ${label}`}
          onClick={() => onChange(clamp(value - 1, 0, max))}
          type="button"
        >
          -
        </button>
        <strong>{value}</strong>
        <button
          aria-label={`Increase ${label}`}
          onClick={() => onChange(clamp(value + 1, 0, max))}
          type="button"
        >
          +
        </button>
      </div>
    </div>
  );
}

function RectangleModel({
  vertical,
  horizontal,
  showLabels = true,
}: {
  vertical: number;
  horizontal: number;
  showLabels?: boolean;
}) {
  return (
    <div className="rectangle-model" style={{ "--unit-columns": horizontal } as CSSProperties}>
      <div className="model-top-label">{showLabels ? `x + ${horizontal}` : "horizontal side"}</div>
      <div className="model-left-label">{showLabels ? `x + ${vertical}` : "vertical side"}</div>
      <div className="model-core">
        x<sup>2</sup>
      </div>
      <div className="model-x-column">
        {Array.from({ length: horizontal }, (_, index) => (
          <span key={`top-strip-${index}`}>x</span>
        ))}
      </div>
      <div className="model-x-row">
        {Array.from({ length: vertical }, (_, index) => (
          <span key={`side-strip-${index}`}>x</span>
        ))}
      </div>
      <div className="model-unit-grid">
        {Array.from({ length: vertical * horizontal }, (_, index) => (
          <span key={`model-unit-${index}`}>1</span>
        ))}
      </div>
    </div>
  );
}

function DraggableArrangementBoard({
  complete,
  onReset,
  setTiles,
  tiles,
}: {
  complete: boolean;
  onReset: () => void;
  setTiles: Dispatch<SetStateAction<DragTile[]>>;
  tiles: DragTile[];
}) {
  const boardRef = useRef<HTMLDivElement | null>(null);
  const [dragging, setDragging] = useState<{
    offsetX: number;
    offsetY: number;
    tileId: string;
  } | null>(null);

  const occupiedTargetIds = new Set(tiles.map((tile) => tile.targetId).filter(Boolean));

  const moveTile = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (!dragging || !boardRef.current) {
      return;
    }

    const rect = boardRef.current.getBoundingClientRect();

    setTiles((current) =>
      current.map((tile) => {
        if (tile.id !== dragging.tileId) {
          return tile;
        }

        const size = getTileSize(tile.kind, tile.targetId);
        const x = clamp(event.clientX - rect.left - dragging.offsetX, 0, boardWidth - size.width);
        const y = clamp(event.clientY - rect.top - dragging.offsetY, 0, boardHeight - size.height);

        return { ...tile, x, y, targetId: undefined };
      }),
    );
  };

  const finishDrag = () => {
    if (!dragging) {
      return;
    }

    setTiles((current) => {
      const draggedTile = current.find((tile) => tile.id === dragging.tileId);

      if (!draggedTile) {
        return current;
      }

      const usedTargets = new Set(
        current
          .filter((tile) => tile.id !== dragging.tileId)
          .map((tile) => tile.targetId)
          .filter(Boolean),
      );
      const closestTarget = arrangementTargets
        .filter(
          (target) =>
            target.kind === draggedTile.kind &&
            !usedTargets.has(target.id) &&
            Math.hypot(target.x - draggedTile.x, target.y - draggedTile.y) <= snapDistance,
        )
        .sort(
          (left, right) =>
            Math.hypot(left.x - draggedTile.x, left.y - draggedTile.y) -
            Math.hypot(right.x - draggedTile.x, right.y - draggedTile.y),
        )[0];

      if (!closestTarget) {
        return current;
      }

      return current.map((tile) =>
        tile.id === dragging.tileId
          ? {
              ...tile,
              targetId: closestTarget.id,
              x: closestTarget.x,
              y: closestTarget.y,
            }
          : tile,
      );
    });
    setDragging(null);
  };

  const startDrag = (event: ReactPointerEvent<HTMLButtonElement>, tile: DragTile) => {
    if (!boardRef.current) {
      return;
    }

    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    const rect = boardRef.current.getBoundingClientRect();
    setDragging({
      offsetX: event.clientX - rect.left - tile.x,
      offsetY: event.clientY - rect.top - tile.y,
      tileId: tile.id,
    });
  };

  return (
    <div className="drag-workspace">
      <div
        className={complete ? "drag-board complete" : "drag-board"}
        onPointerCancel={finishDrag}
        onPointerLeave={finishDrag}
        onPointerMove={moveTile}
        onPointerUp={finishDrag}
        ref={boardRef}
      >
        <div className="drag-board-label palette-label">Tile bank</div>
        <div className="drag-board-label target-label">Build one rectangle</div>

        {arrangementTargets.map((target) => {
          const size = getTargetSize(target);
          const filled = occupiedTargetIds.has(target.id);

          return (
            <div
              aria-hidden="true"
              className={`drag-target ${target.kind} ${target.orientation ?? ""} ${
                filled ? "filled" : ""
              }`}
              key={target.id}
              style={{
                height: size.height,
                left: target.x,
                top: target.y,
                width: size.width,
              }}
            />
          );
        })}

        {tiles.map((tile) => {
          const size = getTileSize(tile.kind, tile.targetId);
          const target = getTarget(tile.targetId);

          return (
            <button
              aria-label={`Drag ${tile.label}`}
              className={`drag-tile ${tile.kind} ${target?.orientation ?? ""} ${
                tile.targetId ? "snapped" : ""
              } ${dragging?.tileId === tile.id ? "dragging" : ""}`}
              key={tile.id}
              onPointerDown={(event) => startDrag(event, tile)}
              style={{
                height: size.height,
                left: tile.x,
                top: tile.y,
                width: size.width,
              }}
              type="button"
            >
              {tile.kind === "xSquare" ? (
                <>
                  x<sup>2</sup>
                </>
              ) : (
                tile.label.startsWith("x") ? "x" : "1"
              )}
            </button>
          );
        })}
      </div>
      <div className="drag-toolbar">
        <span>Drag tiles close to a faded slot. They snap into place.</span>
        <button onClick={onReset} type="button">
          <RotateCcw aria-hidden="true" size={16} />
          Reset tiles
        </button>
      </div>
    </div>
  );
}

function SubstituteVisual({ root }: { root: -2 | -4 }) {
  const positive = root === -2 ? 12 : 24;
  const negative = root === -2 ? 12 : 24;
  const squareValue = root * root;
  const linearValue = 6 * root;

  return (
    <div className="substitute-visual">
      <div className="substitute-equation">
        <span>
          x = {root}: {squareValue} + ({linearValue}) + 8 = 0
        </span>
      </div>
      <div className="cancel-balance" aria-label="Positive and negative tiles cancel">
        <div>
          <strong>Positive tiles</strong>
          <div className="balance-stack positive">
            {Array.from({ length: Math.min(positive, 12) }, (_, index) => (
              <span key={`positive-${index}`} />
            ))}
          </div>
          <small>{positive} total positives</small>
        </div>
        <div className="equals-zero">cancel</div>
        <div>
          <strong>Negative tiles</strong>
          <div className="balance-stack negative">
            {Array.from({ length: Math.min(negative, 12) }, (_, index) => (
              <span key={`negative-${index}`} />
            ))}
          </div>
          <small>{negative} total negatives</small>
        </div>
      </div>
    </div>
  );
}

function CompletingSquareVisual({ missingUnits }: { missingUnits: number }) {
  return (
    <div className="complete-square-visual">
      <div className="square-build">
        <div className="square-main">
          x<sup>2</sup>
        </div>
        <div className="square-strip right">3x</div>
        <div className="square-strip bottom">3x</div>
        <div className="corner-grid" aria-label="Nine corner unit spaces">
          {Array.from({ length: 9 }, (_, index) => {
            const isGiven = index < 2;
            const isMissing = index >= 2 && index < 2 + missingUnits;
            return (
              <span
                className={isGiven ? "given" : isMissing ? "missing" : ""}
                key={`corner-${index}`}
              >
                1
              </span>
            );
          })}
        </div>
      </div>
      <div className="square-readout">
        <span>Corner needed: 3 x 3 = 9</span>
        <strong>Current units: 2</strong>
        <strong>Missing units: {missingUnits}</strong>
      </div>
    </div>
  );
}

function Feedback({ good, children }: { good: boolean; children: React.ReactNode }) {
  return <div className={good ? "feedback good" : "feedback"}>{children}</div>;
}

export function QuadraticActivity() {
  const [activeScreen, setActiveScreen] = useState(0);
  const [tileCounts, setTileCounts] = useState<TileCounts>({ xSquare: 0, xTile: 0, unit: 0 });
  const [arrangeTiles, setArrangeTiles] = useState<DragTile[]>(() => createArrangementTiles());
  const [horizontalSide, setHorizontalSide] = useState("");
  const [verticalSide, setVerticalSide] = useState("");
  const [factorChoice, setFactorChoice] = useState("");
  const [rootA, setRootA] = useState("");
  const [rootB, setRootB] = useState("");
  const [checkRoot, setCheckRoot] = useState<-2 | -4>(-2);
  const [checkedRoots, setCheckedRoots] = useState({ minus2: false, minus4: false });
  const [repeatChoice, setRepeatChoice] = useState("");
  const [missingUnits, setMissingUnits] = useState(0);
  const [reflection, setReflection] = useState("");
  const [reflectionVisual, setReflectionVisual] = useState("");
  const [reflectionEquation, setReflectionEquation] = useState("");
  const arrangedTargetIds = useMemo(
    () => new Set(arrangeTiles.map((tile) => tile.targetId).filter(Boolean)),
    [arrangeTiles],
  );
  const arrangementComplete = arrangementTargets.every((target) => arrangedTargetIds.has(target.id));

  const completedScreens = useMemo(
    () => [
      true,
      isCorrectTileBuild(tileCounts),
      arrangementComplete,
      horizontalSide === "x + 4" && verticalSide === "x + 2",
      factorChoice === factorChoices[1],
      includesBothRoots(rootA, rootB, -2, -4),
      checkedRoots.minus2 && checkedRoots.minus4,
      repeatChoice === repeatChoices[0],
      missingUnits === 7,
      reflection.trim().length >= 40 && Boolean(reflectionVisual) && Boolean(reflectionEquation),
    ],
    [
      arrangementComplete,
      checkedRoots.minus2,
      checkedRoots.minus4,
      factorChoice,
      horizontalSide,
      missingUnits,
      reflection,
      reflectionEquation,
      reflectionVisual,
      repeatChoice,
      rootA,
      rootB,
      tileCounts,
      verticalSide,
    ],
  );

  const progress = Math.round(
    (completedScreens.filter(Boolean).length / completedScreens.length) * 100,
  );
  const screen = screens[activeScreen];

  const resetActivity = () => {
    setActiveScreen(0);
    setTileCounts({ xSquare: 0, xTile: 0, unit: 0 });
    setArrangeTiles(createArrangementTiles());
    setHorizontalSide("");
    setVerticalSide("");
    setFactorChoice("");
    setRootA("");
    setRootB("");
    setCheckRoot(-2);
    setCheckedRoots({ minus2: false, minus4: false });
    setRepeatChoice("");
    setMissingUnits(0);
    setReflection("");
    setReflectionVisual("");
    setReflectionEquation("");
  };

  const goToNext = () => setActiveScreen((current) => Math.min(current + 1, screens.length - 1));
  const goToPrevious = () => setActiveScreen((current) => Math.max(current - 1, 0));

  return (
    <main className="activity-page">
      <aside className="activity-rail" aria-label="Activity screens">
        <div className="rail-brand">
          <Sparkles aria-hidden="true" size={22} />
          <div>
            <span>Visual Quadratics</span>
            <strong>{progress}% ready</strong>
          </div>
        </div>
        <div className="progress-track" aria-label={`${progress}% complete`}>
          <span style={{ width: `${progress}%` }} />
        </div>
        <nav className="screen-list">
          {screens.map((item, index) => (
            <button
              className={index === activeScreen ? "active" : ""}
              key={item.number}
              onClick={() => setActiveScreen(index)}
              type="button"
            >
              <span>{item.number}</span>
              <strong>{item.shortTitle}</strong>
              {completedScreens[index] ? (
                <CheckCircle2 aria-hidden="true" size={16} />
              ) : (
                <Circle aria-hidden="true" size={16} />
              )}
            </button>
          ))}
        </nav>
        <Link className="studio-link" href="/studio">
          Open freeform studio
        </Link>
        <Link className="studio-link" href="/art">
          Open art mode
        </Link>
        <Link className="studio-link" href="/fractal">
          Open fractal mode
        </Link>
        <Link className="studio-link" href="/amplify">
          Open submission piece
        </Link>
        <Link className="studio-link" href="/seascape">
          Open seascape mode
        </Link>
      </aside>

      <section className="activity-shell" aria-labelledby="activity-title">
        <header className="activity-header">
          <div>
            <p className="eyebrow">Screen {screen.number} of 10</p>
            <h1 id="activity-title">{screen.title}</h1>
            <p>{screen.intent}</p>
          </div>
          <div className="activity-equation">
            <span>Current equation</span>
            <strong>{screen.equation ?? "Visual reasoning + explanation"}</strong>
          </div>
        </header>

        <section className="activity-card">
          <div className="activity-card-top">
            <StatusPill complete={completedScreens[activeScreen]} />
            <div className="screen-actions">
              <button aria-label="Reset activity" onClick={resetActivity} title="Reset activity" type="button">
                <RotateCcw aria-hidden="true" size={18} />
              </button>
            </div>
          </div>

          {activeScreen === 0 ? (
            <div className="screen-layout intro-screen">
              <div className="screen-copy">
                <h2>Start with the picture.</h2>
                <p>
                  A quadratic can be read as area. In this activity, each expression becomes a
                  tile model, each rectangle becomes a factorization, and each factor becomes a
                  solution.
                </p>
                <div className="concept-strip">
                  <span>Build</span>
                  <span>Arrange</span>
                  <span>Factor</span>
                  <span>Solve</span>
                  <span>Explain</span>
                </div>
                <Feedback good>
                  Exploration comes first. The goal is not speed; the goal is to make the
                  equation visible.
                </Feedback>
              </div>
              <div className="visual-stage hero-visual">
                <RectangleModel horizontal={4} vertical={2} />
              </div>
            </div>
          ) : null}

          {activeScreen === 1 ? (
            <div className="screen-layout">
              <div className="screen-copy">
                <h2>Build x<sup>2</sup> + 6x + 8.</h2>
                <p>
                  Add tiles until the model contains exactly one x-square, six x-tiles, and
                  eight unit tiles.
                </p>
                <div className="counter-grid">
                  <TileCounter
                    label="x-square"
                    max={2}
                    onChange={(value) => setTileCounts((current) => ({ ...current, xSquare: value }))}
                    value={tileCounts.xSquare}
                  />
                  <TileCounter
                    label="x-tiles"
                    max={10}
                    onChange={(value) => setTileCounts((current) => ({ ...current, xTile: value }))}
                    value={tileCounts.xTile}
                  />
                  <TileCounter
                    label="unit tiles"
                    max={12}
                    onChange={(value) => setTileCounts((current) => ({ ...current, unit: value }))}
                    value={tileCounts.unit}
                  />
                </div>
                <Feedback good={isCorrectTileBuild(tileCounts)}>
                  {isCorrectTileBuild(tileCounts)
                    ? "The expression is modeled. Now the same tiles can be rearranged."
                    : "Keep matching the coefficients: 1 square, 6 x-tiles, 8 units."}
                </Feedback>
              </div>
              <div className="visual-stage">
                <TilePile counts={tileCounts} />
              </div>
            </div>
          ) : null}

          {activeScreen === 2 ? (
            <div className="screen-layout">
              <div className="screen-copy">
                <h2>Drag the tiles into one rectangle.</h2>
                <p>
                  Move every tile from the bank into the faded rectangle mat. The x-square
                  belongs in the corner, x-tiles build the edges, and unit tiles fill the
                  corner.
                </p>
                <Feedback good={arrangementComplete}>
                  {arrangementComplete
                    ? "Nice. You arranged all 15 tiles into a rectangle that uses 6 x-tiles and 8 units."
                    : "Drag each tile close to a matching faded slot. It will snap into place when it is close enough."}
                </Feedback>
              </div>
              <div className="visual-stage drag-stage">
                <DraggableArrangementBoard
                  complete={arrangementComplete}
                  onReset={() => setArrangeTiles(createArrangementTiles())}
                  setTiles={setArrangeTiles}
                  tiles={arrangeTiles}
                />
              </div>
            </div>
          ) : null}

          {activeScreen === 3 ? (
            <div className="screen-layout">
              <div className="screen-copy">
                <h2>Read the side lengths.</h2>
                <p>
                  The x-square contributes x in each direction. The extra strips and units
                  tell you the constant parts of each side.
                </p>
                <div className="side-picker">
                  <div>
                    <span>Horizontal side</span>
                    <div className="choice-grid compact">
                      {sideOptions.map((option) => (
                        <button
                          className={horizontalSide === option ? "selected" : ""}
                          key={`horizontal-${option}`}
                          onClick={() => setHorizontalSide(option)}
                          type="button"
                        >
                          {option}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div>
                    <span>Vertical side</span>
                    <div className="choice-grid compact">
                      {sideOptions.map((option) => (
                        <button
                          className={verticalSide === option ? "selected" : ""}
                          key={`vertical-${option}`}
                          onClick={() => setVerticalSide(option)}
                          type="button"
                        >
                          {option}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
                <Feedback good={horizontalSide === "x + 4" && verticalSide === "x + 2"}>
                  {horizontalSide === "x + 4" && verticalSide === "x + 2"
                    ? "Yes. The rectangle has side lengths x + 4 and x + 2."
                    : "Look at how many x-strips run along each edge."}
                </Feedback>
              </div>
              <div className="visual-stage">
                <RectangleModel horizontal={4} vertical={2} />
              </div>
            </div>
          ) : null}

          {activeScreen === 4 ? (
            <div className="screen-layout">
              <div className="screen-copy">
                <h2>Connect area to factors.</h2>
                <p>
                  The original expression is the area. The side lengths multiply to make the
                  same area.
                </p>
                <div className="choice-stack">
                  {factorChoices.map((choice) => (
                    <button
                      className={factorChoice === choice ? "selected" : ""}
                      key={choice}
                      onClick={() => setFactorChoice(choice)}
                      type="button"
                    >
                      {choice}
                    </button>
                  ))}
                </div>
                <Feedback good={factorChoice === factorChoices[1]}>
                  {factorChoice === factorChoices[1]
                    ? "The picture and the algebra agree: x^2 + 6x + 8 = (x + 2)(x + 4)."
                    : "Multiply the side lengths from the rectangle and compare the middle term and constant."}
                </Feedback>
              </div>
              <div className="visual-stage equation-bridge">
                <RectangleModel horizontal={4} vertical={2} />
                <div className="bridge-equation">
                  <span>area</span>
                  <strong>x<sup>2</sup> + 6x + 8</strong>
                  <span>side x side</span>
                  <strong>(x + 2)(x + 4)</strong>
                </div>
              </div>
            </div>
          ) : null}

          {activeScreen === 5 ? (
            <div className="screen-layout">
              <div className="screen-copy">
                <h2>Use the zero product idea.</h2>
                <p>
                  If two factors multiply to zero, at least one factor must be zero. Enter
                  both solutions.
                </p>
                <div className="root-entry">
                  <label>
                    First root
                    <input
                      inputMode="numeric"
                      onChange={(event) => setRootA(event.target.value)}
                      placeholder="-2"
                      type="number"
                      value={rootA}
                    />
                  </label>
                  <label>
                    Second root
                    <input
                      inputMode="numeric"
                      onChange={(event) => setRootB(event.target.value)}
                      placeholder="-4"
                      type="number"
                      value={rootB}
                    />
                  </label>
                </div>
                <Feedback good={includesBothRoots(rootA, rootB, -2, -4)}>
                  {includesBothRoots(rootA, rootB, -2, -4)
                    ? "Correct. x + 2 = 0 gives -2, and x + 4 = 0 gives -4."
                    : "Set each factor equal to zero: x + 2 = 0 and x + 4 = 0."}
                </Feedback>
              </div>
              <div className="visual-stage zero-product">
                <div>
                  <span>x + 2 = 0</span>
                  <strong>x = -2</strong>
                </div>
                <div>
                  <span>x + 4 = 0</span>
                  <strong>x = -4</strong>
                </div>
              </div>
            </div>
          ) : null}

          {activeScreen === 6 ? (
            <div className="screen-layout">
              <div className="screen-copy">
                <h2>Check each solution visually.</h2>
                <p>
                  Substitute each root into x^2 + 6x + 8. Positive and negative tiles should
                  balance to zero.
                </p>
                <div className="choice-grid">
                  <button
                    className={checkRoot === -2 ? "selected" : ""}
                    onClick={() => setCheckRoot(-2)}
                    type="button"
                  >
                    Check x = -2
                  </button>
                  <button
                    className={checkRoot === -4 ? "selected" : ""}
                    onClick={() => setCheckRoot(-4)}
                    type="button"
                  >
                    Check x = -4
                  </button>
                </div>
                <button
                  className="primary-action"
                  onClick={() =>
                    setCheckedRoots((current) =>
                      checkRoot === -2
                        ? { ...current, minus2: true }
                        : { ...current, minus4: true },
                    )
                  }
                  type="button"
                >
                  <CheckCircle2 aria-hidden="true" size={18} />
                  Mark this check complete
                </button>
                <Feedback good={checkedRoots.minus2 && checkedRoots.minus4}>
                  {checkedRoots.minus2 && checkedRoots.minus4
                    ? "Both roots check out: each substitution makes a zero total."
                    : "View and mark both substitutions to confirm the solutions."}
                </Feedback>
              </div>
              <div className="visual-stage">
                <SubstituteVisual root={checkRoot} />
              </div>
            </div>
          ) : null}

          {activeScreen === 7 ? (
            <div className="screen-layout">
              <div className="screen-copy">
                <h2>Try x<sup>2</sup> + 6x + 5 with less help.</h2>
                <p>
                  Use the same idea: find two positive numbers that multiply to 5 and add to
                  6, then turn the factors into roots.
                </p>
                <div className="choice-stack">
                  {repeatChoices.map((choice) => (
                    <button
                      className={repeatChoice === choice ? "selected" : ""}
                      key={choice}
                      onClick={() => setRepeatChoice(choice)}
                      type="button"
                    >
                      {choice}
                    </button>
                  ))}
                </div>
                <Feedback good={repeatChoice === repeatChoices[0]}>
                  {repeatChoice === repeatChoices[0]
                    ? "Yes. The rectangle is x + 1 by x + 5, so the roots are -1 and -5."
                    : "The corner has 5 units, so the constant parts must multiply to 5 and add to 6."}
                </Feedback>
              </div>
              <div className="visual-stage">
                <RectangleModel horizontal={5} vertical={1} />
              </div>
            </div>
          ) : null}

          {activeScreen === 8 ? (
            <div className="screen-layout">
              <div className="screen-copy">
                <h2>Complete the square.</h2>
                <p>
                  For x^2 + 6x + 2, split the 6x into two 3x strips. The corner wants 9
                  units, but the expression only has 2. Adjust the missing units until the
                  square is complete.
                </p>
                <label className="missing-slider">
                  Missing units: <strong>{missingUnits}</strong>
                  <input
                    max="9"
                    min="0"
                    onChange={(event) => setMissingUnits(Number(event.target.value))}
                    type="range"
                    value={missingUnits}
                  />
                </label>
                <Feedback good={missingUnits === 7}>
                  {missingUnits === 7
                    ? "Exactly. Add 7 more units to the 2 you have, making the 9-unit corner for (x + 3)^2."
                    : "The corner is 3 by 3. Compare the 9 spaces it needs with the 2 units you already have."}
                </Feedback>
                <div className="completion-equation">
                  <span>x^2 + 6x + 2 = 0</span>
                  <span>x^2 + 6x = -2</span>
                  <span>(x + 3)^2 = 7</span>
                  <strong>x = -3 +/- sqrt(7)</strong>
                </div>
              </div>
              <div className="visual-stage">
                <CompletingSquareVisual missingUnits={missingUnits} />
              </div>
            </div>
          ) : null}

          {activeScreen === 9 ? (
            <div className="screen-layout">
              <div className="screen-copy">
                <h2>Write the connection.</h2>
                <p>
                  Reference at least one visual model and one equation. A strong reflection
                  explains how the picture helped the algebra make sense.
                </p>
                <div className="reflection-pickers">
                  <div>
                    <span>Visual reference</span>
                    <div className="choice-grid compact">
                      {["tiles", "rectangle", "zero pairs", "missing corner"].map((choice) => (
                        <button
                          className={reflectionVisual === choice ? "selected" : ""}
                          key={choice}
                          onClick={() => setReflectionVisual(choice)}
                          type="button"
                        >
                          {choice}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div>
                    <span>Equation reference</span>
                    <div className="choice-grid compact">
                      {["x^2 + 6x + 8", "(x + 2)(x + 4)", "x = -2, -4", "(x + 3)^2 = 7"].map(
                        (choice) => (
                          <button
                            className={reflectionEquation === choice ? "selected" : ""}
                            key={choice}
                            onClick={() => setReflectionEquation(choice)}
                            type="button"
                          >
                            {choice}
                          </button>
                        ),
                      )}
                    </div>
                  </div>
                </div>
                <textarea
                  aria-label="Reflection response"
                  onChange={(event) => setReflection(event.target.value)}
                  placeholder="The rectangle helped me see..."
                  value={reflection}
                />
                <Feedback
                  good={
                    reflection.trim().length >= 40 &&
                    Boolean(reflectionVisual) &&
                    Boolean(reflectionEquation)
                  }
                >
                  {reflection.trim().length >= 40 && reflectionVisual && reflectionEquation
                    ? "Reflection complete. You connected a visual model to an equation."
                    : "Choose one visual, choose one equation, and write a few complete sentences."}
                </Feedback>
              </div>
              <div className="visual-stage reflection-stage">
                <Lightbulb aria-hidden="true" size={42} />
                <h3>One sentence frame</h3>
                <p>
                  The {reflectionVisual || "visual model"} helped me understand{" "}
                  {reflectionEquation || "the equation"} because...
                </p>
              </div>
            </div>
          ) : null}
        </section>

        <footer className="activity-footer">
          <button disabled={activeScreen === 0} onClick={goToPrevious} type="button">
            <ArrowLeft aria-hidden="true" size={18} />
            Previous
          </button>
          <div className="footer-hint">
            <MousePointer2 aria-hidden="true" size={16} />
            {completedScreens[activeScreen]
              ? "This screen is complete. Keep going."
              : "Try the interaction on this screen, then continue."}
          </div>
          <button disabled={activeScreen === screens.length - 1} onClick={goToNext} type="button">
            Next
            <ArrowRight aria-hidden="true" size={18} />
          </button>
        </footer>
      </section>
    </main>
  );
}
