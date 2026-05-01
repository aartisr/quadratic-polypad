"use client";

import {
  Box,
  ChartColumn,
  ChartScatter,
  Cloud,
  Database,
  Dice5,
  Download,
  DraftingCompass,
  GalleryHorizontalEnd,
  Image as ImageIcon,
  Pause,
  Play,
  RotateCcw,
  Ruler,
  Shuffle,
  Sun,
  Triangle,
  Waves,
  Wind,
} from "lucide-react";
import Link from "next/link";
import type { PointerEvent as ReactPointerEvent } from "react";
import { useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";

type PaletteName = "morning" | "noon" | "sunset" | "moonlit";

type SeascapeOptions = {
  cloudCover: number;
  palette: PaletteName;
  seed: number;
  sun: number;
  tide: number;
  waveEnergy: number;
  wind: number;
};

type DragHandle = "cloud" | "shore" | "sun" | "wave";
type ViewMode = "twoD" | "threeD";
type WaveBand = "calm" | "rolling" | "surge";

type BuoySample = {
  band: WaveBand;
  height: number;
  id: number;
  screenX: number;
  screenY: number;
};

type WaveDataSummary = {
  average: number;
  calmCount: number;
  cloudChance: number;
  eventCount: number;
  eventProbability: number;
  max: number;
  median: number;
  rollingCount: number;
  sampleCount: number;
  surgeCount: number;
};

type GeometrySummary = {
  buoyHeight: number;
  buoyRadius: number;
  buoyVolume: number;
  scaleFactor: number;
  shoreArc: number;
  shoreChord: number;
  sailAngle: number;
  sailArea: number;
  sailBase: number;
  sailHeight: number;
  sailHypotenuse: number;
  sailPerimeter: number;
  sailPrismVolume: number;
};

const palettes: Array<{ key: PaletteName; label: string }> = [
  { key: "morning", label: "Morning" },
  { key: "noon", label: "Noon" },
  { key: "sunset", label: "Sunset" },
  { key: "moonlit", label: "Moonlit" },
];

function makeRandom(seed: number) {
  let state = seed >>> 0;

  return () => {
    state = (1664525 * state + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

function lerp(left: number, right: number, amount: number) {
  return left + (right - left) * amount;
}

function inverseLerp(left: number, right: number, value: number) {
  return (value - left) / (right - left);
}

function clampValue(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

function formatPercent(value: number) {
  return `${Math.round(value * 100)}%`;
}

function quadraticPoint(
  start: [number, number],
  control: [number, number],
  end: [number, number],
  t: number,
) {
  const inverse = 1 - t;

  return [
    inverse * inverse * start[0] + 2 * inverse * t * control[0] + t * t * end[0],
    inverse * inverse * start[1] + 2 * inverse * t * control[1] + t * t * end[1],
  ] as const;
}

function stageMetrics(options: Pick<SeascapeOptions, "sun" | "tide" | "waveEnergy">) {
  const width = 1000;
  const height = 620;
  const horizon = height * lerp(0.52, 0.6, options.tide);
  const shore = height * lerp(0.68, 0.77, options.tide);
  const sunX = width * lerp(0.18, 0.82, options.sun);
  const sunY = height * lerp(0.12, 0.42, options.sun);
  const waveY = horizon + 24 + 3 * ((shore - horizon) / 6);
  const waveControlY = waveY - lerp(28, 92, options.waveEnergy);

  return { height, horizon, shore, sunX, sunY, waveControlY, waveY, width };
}

function classifyWave(height: number): WaveBand {
  if (height >= 0.68) {
    return "surge";
  }

  if (height >= 0.42) {
    return "rolling";
  }

  return "calm";
}

function buildWaveSamples(options: SeascapeOptions) {
  const metrics = stageMetrics(options);
  const random = makeRandom(options.seed + 90210);
  const phase = options.seed * 0.017;
  const sampleCount = 28;
  const samples: BuoySample[] = [];

  for (let index = 0; index < sampleCount; index += 1) {
    const normalized = (index + 0.5) / sampleCount;
    const row = index % 4;
    const curvePulse = Math.sin(normalized * Math.PI * (3.4 + options.wind * 2.2) + phase) * 0.13;
    const shorePulse = Math.cos((normalized * 2.1 + options.tide) * Math.PI) * 0.08;
    const noise = (random() - 0.5) * 0.24;
    const height = clampValue(
      0.16 + options.waveEnergy * 0.46 + options.wind * 0.18 + options.tide * 0.09 + curvePulse + shorePulse + noise,
      0.05,
      0.98,
    );
    const waterDepth = metrics.shore - metrics.horizon;
    const screenX = lerp(metrics.width * 0.07, metrics.width * 0.93, normalized);
    const screenY =
      metrics.horizon + waterDepth * lerp(0.16, 0.74, row / 3) + Math.sin(phase + index * 0.82) * 9 - height * 18;

    samples.push({
      band: classifyWave(height),
      height,
      id: index,
      screenX,
      screenY,
    });
  }

  return samples;
}

function summarizeWaveSamples(samples: BuoySample[], threshold: number, cloudCover: number): WaveDataSummary {
  const sampleCount = samples.length;
  const sorted = [...samples].sort((left, right) => left.height - right.height);
  const total = samples.reduce((sum, sample) => sum + sample.height, 0);
  const eventCount = samples.filter((sample) => sample.height >= threshold).length;

  return {
    average: total / sampleCount,
    calmCount: samples.filter((sample) => sample.band === "calm").length,
    cloudChance: cloudCover,
    eventCount,
    eventProbability: eventCount / sampleCount,
    max: sorted[sampleCount - 1]?.height ?? 0,
    median:
      ((sorted[Math.floor((sampleCount - 1) / 2)]?.height ?? 0) +
        (sorted[Math.ceil((sampleCount - 1) / 2)]?.height ?? 0)) /
      2,
    rollingCount: samples.filter((sample) => sample.band === "rolling").length,
    sampleCount,
    surgeCount: samples.filter((sample) => sample.band === "surge").length,
  };
}

function measureQuadraticArc(
  start: [number, number],
  control: [number, number],
  end: [number, number],
  steps = 42,
) {
  let length = 0;
  let previous = start;

  for (let index = 1; index <= steps; index += 1) {
    const point = quadraticPoint(start, control, end, index / steps);
    length += Math.hypot(point[0] - previous[0], point[1] - previous[1]);
    previous = [point[0], point[1]];
  }

  return length;
}

function buildGeometrySummary(options: SeascapeOptions, dataSummary: WaveDataSummary): GeometrySummary {
  const metrics = stageMetrics(options);
  const shoreLift = lerp(10, 34, options.waveEnergy);
  const shoreArc =
    measureQuadraticArc([0, metrics.shore], [metrics.width * 0.28, metrics.shore + shoreLift], [metrics.width * 0.52, metrics.shore + 6]) +
    measureQuadraticArc(
      [metrics.width * 0.52, metrics.shore + 6],
      [metrics.width * 0.72, metrics.shore - shoreLift * 0.55],
      [metrics.width, metrics.shore + 20],
    );
  const shoreChord = Math.hypot(metrics.width, 20);
  const sailBase = 4.2 + options.wind * 2.2;
  const sailHeight = 6.4 + options.sun * 3.4;
  const sailHypotenuse = Math.hypot(sailBase, sailHeight);
  const sailArea = (sailBase * sailHeight) / 2;
  const sailPerimeter = sailBase + sailHeight + sailHypotenuse;
  const buoyRadius = 0.62 + dataSummary.eventProbability * 0.95;
  const buoyHeight = 1.8 + options.tide * 2.4;
  const buoyVolume = Math.PI * buoyRadius * buoyRadius * buoyHeight;
  const sailPrismVolume = sailArea * (0.45 + options.waveEnergy * 0.45);
  const scaleFactor = 1 + options.cloudCover * 0.55 + options.tide * 0.25;

  return {
    buoyHeight,
    buoyRadius,
    buoyVolume,
    scaleFactor,
    shoreArc: shoreArc / 100,
    shoreChord: shoreChord / 100,
    sailAngle: (Math.atan2(sailHeight, sailBase) * 180) / Math.PI,
    sailArea,
    sailBase,
    sailHeight,
    sailHypotenuse,
    sailPerimeter,
    sailPrismVolume,
  };
}

function quadraticWavePath(width: number, y: number, controlY: number, wavelength = 164) {
  const commands = [`M 0 ${y.toFixed(2)}`];

  for (let x = -wavelength; x <= width + wavelength; x += wavelength) {
    const end = x + wavelength;
    const controlX = x + wavelength / 2;
    commands.push(`Q ${controlX.toFixed(2)} ${controlY.toFixed(2)} ${end.toFixed(2)} ${y.toFixed(2)}`);
  }

  return commands.join(" ");
}

function shorelinePath(width: number, shore: number, waveEnergy: number) {
  const lift = lerp(10, 34, waveEnergy);

  return [
    `M 0 ${shore.toFixed(2)}`,
    `Q ${(width * 0.28).toFixed(2)} ${(shore + lift).toFixed(2)} ${(width * 0.52).toFixed(2)} ${(shore + 6).toFixed(2)}`,
    `Q ${(width * 0.72).toFixed(2)} ${(shore - lift * 0.55).toFixed(2)} ${width.toFixed(2)} ${(shore + 20).toFixed(2)}`,
  ].join(" ");
}

function downloadDataUrl(filename: string, dataUrl: string) {
  const anchor = document.createElement("a");
  anchor.href = dataUrl;
  anchor.download = filename;
  anchor.click();
}

function downloadTextFile(filename: string, contents: string, type: string) {
  const blob = new Blob([contents], { type });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  URL.revokeObjectURL(url);
}

function buildPolypadExport(options: SeascapeOptions, geometry: GeometrySummary, summary: WaveDataSummary) {
  const metrics = stageMetrics(options);
  const wavePath = quadraticWavePath(1000, metrics.waveY - 260, metrics.waveControlY - 260, 150);
  const shore = shorelinePath(1000, metrics.shore - 270, options.waveEnergy);

  return {
    title: "Quadratic Coast Polypad Export",
    version: 5,
    options: {
      canvas: "fixed",
      canvasX: 1200,
      canvasY: 760,
      grid: "square-dots",
      sidebar: "geometry,solids,measuring,probability,charts,algebra",
      toolbar: "move,pen,geo,text,equation,image,color",
    },
    tiles: {
      viewport: {
        name: "initial-viewport",
        width: 1200,
        height: 760,
      },
      title: {
        name: "text",
        x: -520,
        y: -330,
        width: 540,
        fontSize: 24,
        html: "<b>Quadratic Coast</b><br/>Use the wave, tide, wind, and probability values to rebuild or extend the model.",
      },
      waveEquation: {
        name: "equation",
        x: -520,
        y: -210,
        expr: `y = ${(-(0.14 + options.waveEnergy * 0.42)).toFixed(2)}(x-h)^2+k`,
        evaluate: false,
        fontSize: 24,
      },
      shoreEquation: {
        name: "equation",
        x: -520,
        y: -145,
        expr: `shoreline\\ arc \\approx ${geometry.shoreArc.toFixed(2)}`,
        evaluate: false,
        fontSize: 22,
      },
      probability: {
        name: "text",
        x: -520,
        y: -70,
        width: 440,
        fontSize: 18,
        html: `P(high wave) = ${summary.eventCount}/${summary.sampleCount} = ${formatPercent(summary.eventProbability)}`,
      },
      sailTriangle: {
        name: "polygon",
        x: 110,
        y: -20,
        shape: `0 0,${Math.round(geometry.sailBase * 30)} 0,0 ${Math.round(-geometry.sailHeight * 30)}`,
        scale: 1,
        textLabel: "sail triangle",
        textLabelFontSize: 16,
      },
      dock: {
        name: "rectangle",
        x: 320,
        y: 160,
        width: 160,
        height: 58,
        cornerRadius: 0,
        scale: 1,
        textLabel: "dock rectangle",
        textLabelFontSize: 16,
      },
      buoy: {
        name: "circle",
        x: 520,
        y: 80,
        radius: Math.round(28 + geometry.buoyRadius * 10),
        textLabel: "buoy circle",
        textLabelFontSize: 16,
      },
      ruler: {
        name: "ruler",
        x: 135,
        y: 185,
        width: 220,
        isFixed: false,
      },
      protractor: {
        name: "protractor",
        x: 90,
        y: 22,
        width: 130,
      },
      meanCard: {
        name: "number-card",
        x: 520,
        y: -100,
        value: Number((summary.average * 10).toFixed(1)),
        valueStr: `mean ${((summary.average * 10)).toFixed(1)}`,
      },
      surgeCard: {
        name: "number-card",
        x: 520,
        y: -20,
        value: summary.surgeCount,
        valueStr: `surge ${summary.surgeCount}`,
      },
    },
    strokes: {
      wave: {
        points: wavePath,
        color: "#2f89a2",
        brush: "marker",
      },
      shoreline: {
        points: shore,
        color: "#4867a8",
        brush: "pen",
      },
    },
    metadata: {
      source: "quadratic-polypad seascape",
      note: "This JSON follows Mathigon PolypadData shape. PNG exports are safer for manual Amplify upload; this JSON is intended for Polypad API unSerialize/import workflows.",
      controls: options,
      geometry,
      probability: summary,
    },
  };
}

function drawCloud(
  context: CanvasRenderingContext2D,
  x: number,
  y: number,
  scale: number,
  drift: number,
  alpha: number,
) {
  context.save();
  context.translate(x + drift, y);
  context.scale(scale, scale);
  context.fillStyle = `rgba(255, 255, 255, ${alpha})`;
  context.beginPath();
  context.moveTo(-86, 30);
  context.quadraticCurveTo(-66, -6, -32, 16);
  context.quadraticCurveTo(-10, -26, 26, 6);
  context.quadraticCurveTo(54, -6, 82, 28);
  context.quadraticCurveTo(30, 46, -86, 30);
  context.fill();
  context.fillStyle = `rgba(174, 194, 186, ${alpha * 0.18})`;
  context.beginPath();
  context.moveTo(-76, 30);
  context.quadraticCurveTo(0, 48, 86, 30);
  context.quadraticCurveTo(14, 38, -76, 30);
  context.fill();
  context.restore();
}

function drawBird(
  context: CanvasRenderingContext2D,
  x: number,
  y: number,
  scale: number,
  alpha: number,
) {
  context.save();
  context.translate(x, y);
  context.scale(scale, scale);
  context.strokeStyle = `rgba(23, 33, 31, ${alpha})`;
  context.lineCap = "round";
  context.lineWidth = 2.2;
  context.beginPath();
  context.moveTo(-16, 0);
  context.quadraticCurveTo(-7, -9, 0, -1);
  context.quadraticCurveTo(8, -10, 17, 0);
  context.stroke();
  context.restore();
}

function drawSail(
  context: CanvasRenderingContext2D,
  x: number,
  y: number,
  scale: number,
  palette: PaletteName,
) {
  context.save();
  context.translate(x, y);
  context.scale(scale, scale);
  context.fillStyle = palette === "moonlit" ? "rgba(221, 243, 243, 0.88)" : "rgba(255, 255, 255, 0.92)";
  context.strokeStyle = "rgba(23, 33, 31, 0.3)";
  context.lineWidth = 2;
  context.beginPath();
  context.moveTo(0, -54);
  context.quadraticCurveTo(36, -20, 4, 16);
  context.lineTo(0, -54);
  context.fill();
  context.stroke();
  context.beginPath();
  context.moveTo(0, -50);
  context.quadraticCurveTo(-28, -16, -4, 14);
  context.lineTo(0, -50);
  context.fillStyle = palette === "sunset" ? "rgba(247, 216, 121, 0.9)" : "rgba(174, 227, 215, 0.86)";
  context.fill();
  context.stroke();
  context.fillStyle = "rgba(23, 33, 31, 0.72)";
  context.beginPath();
  context.moveTo(-32, 18);
  context.quadraticCurveTo(0, 34, 36, 18);
  context.quadraticCurveTo(22, 42, -20, 36);
  context.closePath();
  context.fill();
  context.restore();
}

function skyStops(palette: PaletteName) {
  if (palette === "sunset") {
    return ["#f4b47d", "#f7d879", "#dceeea"];
  }

  if (palette === "moonlit") {
    return ["#15232e", "#254254", "#5c7881"];
  }

  if (palette === "morning") {
    return ["#bde4ed", "#f1f8f5", "#f7e4b0"];
  }

  return ["#8fd0eb", "#d6f1f4", "#f7f5df"];
}

function drawSeascape(canvas: HTMLCanvasElement, options: SeascapeOptions, time = 0) {
  const shell = canvas.parentElement;

  if (!shell) {
    return;
  }

  const rect = shell.getBoundingClientRect();
  const width = Math.max(360, rect.width);
  const height = Math.max(460, rect.height);
  const ratio = window.devicePixelRatio || 1;
  const context = canvas.getContext("2d");

  if (!context) {
    return;
  }

  const nextWidth = Math.floor(width * ratio);
  const nextHeight = Math.floor(height * ratio);

  if (canvas.width !== nextWidth || canvas.height !== nextHeight) {
    canvas.width = nextWidth;
    canvas.height = nextHeight;
  }
  canvas.style.width = `${width}px`;
  canvas.style.height = `${height}px`;
  context.setTransform(ratio, 0, 0, ratio, 0, 0);
  context.clearRect(0, 0, width, height);

  const random = makeRandom(options.seed);
  const [skyTop, skyMid, horizonGlow] = skyStops(options.palette);
  const horizon = height * lerp(0.52, 0.6, options.tide);
  const beachStart = height * lerp(0.68, 0.77, options.tide);
  const waveCurvature = lerp(0.55, 1.95, options.waveEnergy);
  const cloudCurvature = lerp(0.72, 1.4, options.cloudCover);

  const sky = context.createLinearGradient(0, 0, 0, horizon);
  sky.addColorStop(0, skyTop);
  sky.addColorStop(0.62, skyMid);
  sky.addColorStop(1, horizonGlow);
  context.fillStyle = sky;
  context.fillRect(0, 0, width, horizon + 4);

  const sunX = width * lerp(0.18, 0.82, options.sun);
  const sunY = height * (options.palette === "moonlit" ? 0.18 : lerp(0.12, 0.42, options.sun));
  const sunPulse = Math.sin(time * 0.8) * 1.8;
  const sunRadius = (options.palette === "moonlit" ? 28 : 38) + sunPulse;
  context.fillStyle =
    options.palette === "moonlit" ? "rgba(232, 244, 246, 0.9)" : "rgba(255, 246, 185, 0.92)";
  context.beginPath();
  context.arc(sunX, sunY, sunRadius, 0, Math.PI * 2);
  context.fill();

  for (let glint = 0; glint < 9; glint += 1) {
    const y = horizon + 18 + glint * 12;
    const widthScale = 58 + glint * 13;
    const phase = Math.sin(time * 1.5 + glint * 0.9) * 12;
    context.strokeStyle =
      options.palette === "moonlit" ? "rgba(223, 246, 244, 0.14)" : "rgba(255, 248, 223, 0.24)";
    context.lineWidth = 2;
    context.beginPath();
    context.moveTo(sunX - widthScale + phase, y);
    context.quadraticCurveTo(sunX, y + 8 + glint * 0.5, sunX + widthScale + phase, y);
    context.stroke();
  }

  const cloudCount = Math.round(lerp(2, 10, options.cloudCover));
  for (let index = 0; index < cloudCount; index += 1) {
    const baseX = random() * width;
    const y = height * (0.08 + random() * 0.28);
    const scale = (0.58 + random() * 0.9) * cloudCurvature;
    const drift = (options.wind - 0.5) * 70 * (0.3 + random()) + time * (8 + options.wind * 32);
    const x = ((baseX + drift + 180) % (width + 360)) - 180;
    drawCloud(context, x, y, scale, 0, options.palette === "moonlit" ? 0.32 : 0.62);
  }

  const birdCount = Math.round(lerp(2, 9, options.wind));
  for (let index = 0; index < birdCount; index += 1) {
    const x = ((random() * width + time * (18 + options.wind * 42) + index * 71) % (width + 120)) - 60;
    const y = height * (0.12 + random() * 0.22) + Math.sin(time + index) * 7;
    drawBird(context, x, y, 0.65 + random() * 0.55, options.palette === "moonlit" ? 0.36 : 0.42);
  }

  const ocean = context.createLinearGradient(0, horizon, 0, beachStart + 20);
  if (options.palette === "moonlit") {
    ocean.addColorStop(0, "#183845");
    ocean.addColorStop(1, "#315b65");
  } else if (options.palette === "sunset") {
    ocean.addColorStop(0, "#366d84");
    ocean.addColorStop(1, "#5e9aa5");
  } else {
    ocean.addColorStop(0, "#2f89a2");
    ocean.addColorStop(1, "#78c4c4");
  }
  context.fillStyle = ocean;
  context.fillRect(0, horizon, width, beachStart - horizon + 32);

  for (let layer = 0; layer < 6; layer += 1) {
    const yBase = horizon + 24 + layer * ((beachStart - horizon) / 6);
    const crest = (8 + layer * 3.4) * waveCurvature;
    const wavelength = lerp(92, 178, 1 - options.wind) - layer * 5;
    const offset = ((options.seed * 0.13 + layer * 39 + time * (18 + options.wind * 48)) % wavelength) - wavelength;

    context.beginPath();
    context.moveTo(0, yBase);
    for (let x = offset; x <= width + wavelength; x += wavelength) {
      const end = x + wavelength;
      const controlX = x + wavelength / 2;
      const controlY = yBase - crest * (0.65 + random() * 0.22);
      context.quadraticCurveTo(controlX, controlY, end, yBase + random() * 3);
    }
    context.lineTo(width, beachStart + 36);
    context.lineTo(0, beachStart + 36);
    context.closePath();
    context.fillStyle =
      layer % 2 === 0 ? "rgba(255, 255, 255, 0.08)" : "rgba(15, 123, 120, 0.1)";
    context.fill();

    context.strokeStyle = `rgba(255, 255, 255, ${0.18 + layer * 0.035})`;
    context.lineWidth = 1.3 + options.waveEnergy * 2;
    context.stroke();
  }

  const beach = context.createLinearGradient(0, beachStart, 0, height);
  beach.addColorStop(0, "#f1d6a4");
  beach.addColorStop(0.58, "#e4bd78");
  beach.addColorStop(1, "#cfa05f");
  context.fillStyle = beach;
  context.beginPath();
  context.moveTo(0, beachStart);
  context.quadraticCurveTo(width * 0.28, beachStart + 26 * waveCurvature, width * 0.52, beachStart + 6);
  context.quadraticCurveTo(width * 0.72, beachStart - 10 * waveCurvature, width, beachStart + 20);
  context.lineTo(width, height);
  context.lineTo(0, height);
  context.closePath();
  context.fill();

  context.strokeStyle = "rgba(255, 255, 255, 0.74)";
  context.lineWidth = 5;
  context.beginPath();
  context.moveTo(0, beachStart);
  context.quadraticCurveTo(width * 0.28, beachStart + 26 * waveCurvature, width * 0.52, beachStart + 6);
  context.quadraticCurveTo(width * 0.72, beachStart - 10 * waveCurvature, width, beachStart + 20);
  context.stroke();

  for (let bead = 0; bead < 28; bead += 1) {
    const t = (bead / 28 + time * (0.018 + options.waveEnergy * 0.018)) % 1;
    const firstSegment = t < 0.52;
    const localT = firstSegment ? t / 0.52 : (t - 0.52) / 0.48;
    const [foamX, foamY] = firstSegment
      ? quadraticPoint([0, beachStart], [width * 0.28, beachStart + 26 * waveCurvature], [width * 0.52, beachStart + 6], localT)
      : quadraticPoint([width * 0.52, beachStart + 6], [width * 0.72, beachStart - 10 * waveCurvature], [width, beachStart + 20], localT);
    context.fillStyle = `rgba(255, 255, 255, ${0.2 + (bead % 5) * 0.08})`;
    context.beginPath();
    context.arc(foamX, foamY + Math.sin(time * 2 + bead) * 2, 1.8 + (bead % 3) * 0.9, 0, Math.PI * 2);
    context.fill();
  }

  const sailX = ((options.seed * 0.19 + time * (10 + options.wind * 24)) % (width + 180)) - 90;
  drawSail(context, sailX, horizon + (beachStart - horizon) * 0.34, 0.72, options.palette);

  context.strokeStyle = "rgba(255, 255, 255, 0.18)";
  context.lineWidth = 1;
  for (let ripple = 0; ripple < 16; ripple += 1) {
    const y = beachStart + 40 + ripple * 13;
    const x = (random() * width + time * 18) % width;
    context.beginPath();
    context.moveTo(x - 44, y);
    context.quadraticCurveTo(x, y + 8, x + 48, y + 1);
    context.stroke();
  }

  context.fillStyle = "rgba(80, 55, 32, 0.13)";
  for (let index = 0; index < 900; index += 1) {
    const x = random() * width;
    const y = beachStart + random() * (height - beachStart);
    const size = 0.5 + random() * 1.2;
    context.fillRect(x, y, size, size);
  }
}

function SeaSlider({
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
    <label className="sea-slider">
      <span>
        {label}
        <strong>{value.toFixed(2)}</strong>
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

function ProbabilityDataLab({
  samples,
  summary,
  threshold,
}: {
  samples: BuoySample[];
  summary: WaveDataSummary;
  threshold: number;
}) {
  const bars: Array<{ band: WaveBand; count: number; label: string }> = [
    { band: "calm", count: summary.calmCount, label: "Calm" },
    { band: "rolling", count: summary.rollingCount, label: "Rolling" },
    { band: "surge", count: summary.surgeCount, label: "Surge" },
  ];
  const chartWidth = 640;
  const chartHeight = 180;
  const plotLeft = 38;
  const plotRight = chartWidth - 26;
  const plotBottom = 148;
  const plotTop = 24;
  const thresholdY = plotBottom - threshold * (plotBottom - plotTop);

  return (
    <section className="sea-data-lab" aria-label="Amplify probability and data lab">
      <article className="sea-data-card wide">
        <div className="sea-card-heading">
          <ChartScatter aria-hidden="true" size={23} />
          <span>buoy sample dot plot</span>
        </div>
        <strong>Each buoy is one wave-height data point generated from the quadratic sea.</strong>
        <svg className="sea-dot-plot" role="img" viewBox={`0 0 ${chartWidth} ${chartHeight}`}>
          <title>Dot plot of virtual buoy wave heights</title>
          <line className="sea-axis" x1={plotLeft} x2={plotRight} y1={plotBottom} y2={plotBottom} />
          <line className="sea-axis" x1={plotLeft} x2={plotLeft} y1={plotTop} y2={plotBottom} />
          {[0, 0.5, 1].map((tick) => {
            const y = plotBottom - tick * (plotBottom - plotTop);

            return (
              <g key={tick}>
                <line className="sea-tick" x1={plotLeft - 5} x2={plotRight} y1={y} y2={y} />
                <text x={plotLeft - 12} y={y + 4}>
                  {(tick * 10).toFixed(0)}
                </text>
              </g>
            );
          })}
          <line className="sea-threshold-line" x1={plotLeft} x2={plotRight} y1={thresholdY} y2={thresholdY} />
          <text className="sea-threshold-label" x={plotRight - 144} y={thresholdY - 8}>
            event threshold
          </text>
          {samples.map((sample, index) => {
            const x = lerp(plotLeft + 18, plotRight - 8, index / Math.max(1, samples.length - 1));
            const y = plotBottom - sample.height * (plotBottom - plotTop);

            return (
              <circle
                className={`sea-dot ${sample.band}${sample.height >= threshold ? " event" : ""}`}
                cx={x}
                cy={y}
                key={sample.id}
                r={sample.height >= threshold ? 7.5 : 6}
              />
            );
          })}
        </svg>
      </article>

      <article className="sea-data-card probability">
        <div className="sea-card-heading">
          <Dice5 aria-hidden="true" size={23} />
          <span>probability event</span>
        </div>
        <strong>
          P(height &ge; {(threshold * 10).toFixed(1)}) = {summary.eventCount}/{summary.sampleCount}
        </strong>
        <div className="sea-probability-score">{formatPercent(summary.eventProbability)}</div>
        <div className="sea-probability-meter" aria-hidden="true">
          <span style={{ width: formatPercent(summary.eventProbability) }} />
        </div>
        <p>Adjust wave curvature, wind, or tide to see the event probability change in real time.</p>
      </article>

      <article className="sea-data-card">
        <div className="sea-card-heading">
          <Database aria-hidden="true" size={23} />
          <span>sample statistics</span>
        </div>
        <div className="sea-stat-grid">
          <div>
            <span>n</span>
            <strong>{summary.sampleCount}</strong>
          </div>
          <div>
            <span>mean</span>
            <strong>{(summary.average * 10).toFixed(1)}</strong>
          </div>
          <div>
            <span>median</span>
            <strong>{(summary.median * 10).toFixed(1)}</strong>
          </div>
          <div>
            <span>max</span>
            <strong>{(summary.max * 10).toFixed(1)}</strong>
          </div>
        </div>
        <p>Cloud cover becomes a second probability model: P(cloudy sky) = {formatPercent(summary.cloudChance)}.</p>
      </article>

      <article className="sea-data-card">
        <div className="sea-card-heading">
          <ChartColumn aria-hidden="true" size={23} />
          <span>categorical distribution</span>
        </div>
        <div className="sea-bars">
          {bars.map((bar) => (
            <div className="sea-bar-row" key={bar.band}>
              <span>{bar.label}</span>
              <div className="sea-bar-track">
                <i className={`sea-bar-fill ${bar.band}`} style={{ width: formatPercent(bar.count / summary.sampleCount) }} />
              </div>
              <strong>{bar.count}</strong>
            </div>
          ))}
        </div>
      </article>

      <article className="sea-data-card investigation">
        <span>Amplify Probability + Data</span>
        <strong>Compare two coast settings and argue which one has the stronger evidence for a surge-heavy day.</strong>
        <p>Students can use counts, proportions, mean, median, and the live dot plot to support a claim from the same visual model.</p>
      </article>
    </section>
  );
}

function ThreeCoastModel({
  className = "sea-three-scene",
  geometry,
  motionEnabled,
  motionSpeed,
  tide,
  waveEnergy,
  wind,
}: {
  className?: string;
  geometry: GeometrySummary;
  motionEnabled: boolean;
  motionSpeed: number;
  tide: number;
  waveEnergy: number;
  wind: number;
}) {
  const hostRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const host = hostRef.current;

    if (!host) {
      return;
    }

    const disposableTextures: THREE.Texture[] = [];
    const scene = new THREE.Scene();
    scene.fog = new THREE.Fog(0xdff1f4, 11, 28);

    const camera = new THREE.PerspectiveCamera(39, 1, 0.1, 100);
    camera.position.set(5.7, 3.95, 6.25);
    camera.lookAt(0, 0.55, 0);

    const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.setClearColor(0xe8f6f5, 1);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    renderer.domElement.setAttribute("aria-label", "Three dimensional geometry model of the quadratic coast");
    renderer.domElement.style.display = "block";
    renderer.domElement.style.height = "100%";
    renderer.domElement.style.width = "100%";
    host.appendChild(renderer.domElement);

    const makeCanvasTexture = (size: number, draw: (context: CanvasRenderingContext2D, size: number) => void) => {
      const canvas = document.createElement("canvas");
      canvas.height = size;
      canvas.width = size;
      const context = canvas.getContext("2d");
      const texture = new THREE.CanvasTexture(canvas);
      texture.colorSpace = THREE.SRGBColorSpace;

      if (context) {
        draw(context, size);
        texture.needsUpdate = true;
      }

      disposableTextures.push(texture);
      return texture;
    };

    const skyTexture = makeCanvasTexture(512, (context, size) => {
      const gradient = context.createLinearGradient(0, 0, 0, size);
      gradient.addColorStop(0, "#9fd4e8");
      gradient.addColorStop(0.44, "#dcefed");
      gradient.addColorStop(0.78, "#fff4ca");
      gradient.addColorStop(1, "#f1d399");
      context.fillStyle = gradient;
      context.fillRect(0, 0, size, size);
    });
    scene.background = skyTexture;

    const sandTexture = makeCanvasTexture(256, (context, size) => {
      const gradient = context.createLinearGradient(0, 0, size, size);
      gradient.addColorStop(0, "#f6d78e");
      gradient.addColorStop(1, "#d9aa62");
      context.fillStyle = gradient;
      context.fillRect(0, 0, size, size);

      for (let index = 0; index < 720; index += 1) {
        const x = (Math.sin(index * 12.9898) * 43758.5453) % 1;
        const y = (Math.sin(index * 78.233) * 24634.6345) % 1;
        const alpha = 0.08 + ((index % 11) / 11) * 0.08;
        context.fillStyle = index % 3 === 0 ? `rgba(118, 83, 36, ${alpha})` : `rgba(255, 246, 213, ${alpha})`;
        context.beginPath();
        context.arc(Math.abs(x) * size, Math.abs(y) * size, 0.6 + (index % 4) * 0.22, 0, Math.PI * 2);
        context.fill();
      }
    });
    sandTexture.wrapS = THREE.RepeatWrapping;
    sandTexture.wrapT = THREE.RepeatWrapping;
    sandTexture.repeat.set(5, 2.4);

    const sailTexture = makeCanvasTexture(256, (context, size) => {
      context.fillStyle = "#f8f5df";
      context.fillRect(0, 0, size, size);
      context.strokeStyle = "rgba(54, 97, 112, 0.16)";
      context.lineWidth = 2;

      for (let offset = -size; offset < size * 2; offset += 22) {
        context.beginPath();
        context.moveTo(offset, 0);
        context.lineTo(offset + size, size);
        context.stroke();
      }

      context.strokeStyle = "rgba(255, 255, 255, 0.48)";
      context.lineWidth = 4;
      context.beginPath();
      context.moveTo(0, 52);
      context.lineTo(size, 28);
      context.stroke();
    });

    const cloudTexture = makeCanvasTexture(256, (context, size) => {
      const gradient = context.createRadialGradient(size * 0.44, size * 0.48, 16, size * 0.48, size * 0.5, size * 0.45);
      gradient.addColorStop(0, "rgba(255,255,255,0.96)");
      gradient.addColorStop(0.72, "rgba(255,255,255,0.78)");
      gradient.addColorStop(1, "rgba(255,255,255,0)");
      context.fillStyle = gradient;
      context.beginPath();
      context.ellipse(size * 0.5, size * 0.54, size * 0.39, size * 0.18, 0, 0, Math.PI * 2);
      context.fill();
      context.beginPath();
      context.ellipse(size * 0.34, size * 0.5, size * 0.16, size * 0.14, 0, 0, Math.PI * 2);
      context.ellipse(size * 0.5, size * 0.43, size * 0.2, size * 0.17, 0, 0, Math.PI * 2);
      context.ellipse(size * 0.66, size * 0.5, size * 0.17, size * 0.13, 0, 0, Math.PI * 2);
      context.fill();
    });

    const cylinderBetween = (
      start: THREE.Vector3,
      end: THREE.Vector3,
      radius: number,
      material: THREE.Material,
      radialSegments = 12,
    ) => {
      const direction = new THREE.Vector3().subVectors(end, start);
      const mesh = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, direction.length(), radialSegments), material);
      mesh.position.copy(start).addScaledVector(direction, 0.5);
      mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), direction.normalize());
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      return mesh;
    };

    const ambient = new THREE.HemisphereLight(0xf7faf9, 0x315b61, 1.55);
    scene.add(ambient);

    const sunLight = new THREE.DirectionalLight(0xfff1b8, 2.65);
    sunLight.position.set(-3.8, 7.4, 4.8);
    sunLight.castShadow = true;
    sunLight.shadow.mapSize.set(1536, 1536);
    sunLight.shadow.camera.left = -8;
    sunLight.shadow.camera.right = 8;
    sunLight.shadow.camera.top = 8;
    sunLight.shadow.camera.bottom = -8;
    sunLight.shadow.camera.near = 0.5;
    sunLight.shadow.camera.far = 22;
    scene.add(sunLight);

    const fillLight = new THREE.DirectionalLight(0x7fb7ff, 0.62);
    fillLight.position.set(6, 4, -5);
    scene.add(fillLight);

    const cloudSprites = [
      { position: [-4.8, 3.6, -5.5], scale: [2.8, 1.1, 1] },
      { position: [1.6, 3.95, -6.2], scale: [3.6, 1.35, 1] },
      { position: [5.1, 3.3, -4.8], scale: [2.3, 0.95, 1] },
    ];
    cloudSprites.forEach((cloud) => {
      const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ depthWrite: false, map: cloudTexture, opacity: 0.88, transparent: true }));
      sprite.position.set(cloud.position[0], cloud.position[1], cloud.position[2]);
      sprite.scale.set(cloud.scale[0], cloud.scale[1], cloud.scale[2]);
      scene.add(sprite);
    });

    const group = new THREE.Group();
    group.scale.setScalar(1.12);
    group.position.y = -0.18;
    scene.add(group);

    const oceanGeometry = new THREE.PlaneGeometry(13.6, 8.2, 96, 56);
    const oceanMaterial = new THREE.MeshPhysicalMaterial({
      clearcoat: 0.8,
      clearcoatRoughness: 0.16,
      color: 0x238a9b,
      emissive: 0x0a4550,
      emissiveIntensity: 0.08,
      metalness: 0.02,
      opacity: 0.9,
      roughness: 0.18,
      side: THREE.DoubleSide,
      transparent: true,
    });
    const ocean = new THREE.Mesh(oceanGeometry, oceanMaterial);
    ocean.position.z = -0.88;
    ocean.rotation.x = -Math.PI / 2;
    ocean.receiveShadow = true;
    group.add(ocean);

    const beachGeometry = new THREE.PlaneGeometry(13.8, 4.5, 64, 20);
    const beachPositions = beachGeometry.attributes.position as THREE.BufferAttribute;

    for (let index = 0; index < beachPositions.count; index += 1) {
      const x = beachPositions.getX(index);
      const y = beachPositions.getY(index);
      const dune = Math.sin(x * 1.45 + y * 0.72) * 0.025 + Math.cos(x * 0.52 - y * 1.8) * 0.018;
      beachPositions.setZ(index, dune);
    }

    beachPositions.needsUpdate = true;
    beachGeometry.computeVertexNormals();

    const beach = new THREE.Mesh(
      beachGeometry,
      new THREE.MeshStandardMaterial({ map: sandTexture, roughness: 0.92 }),
    );
    beach.position.set(0, -0.17, 2.62);
    beach.rotation.x = -Math.PI / 2;
    beach.receiveShadow = true;
    group.add(beach);

    const duneMaterial = new THREE.MeshStandardMaterial({ color: 0xd4a35b, opacity: 0.28, roughness: 0.9, transparent: true });
    for (let line = 0; line < 6; line += 1) {
      const z = 1.55 + line * 0.35;
      const points = Array.from({ length: 28 }, (_, index) => {
        const t = index / 27;
        return new THREE.Vector3(lerp(-6.1, 6.1, t), -0.06, z + Math.sin(t * Math.PI * 3 + line) * 0.06);
      });
      const dune = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), 36, 0.006, 5, false), duneMaterial);
      group.add(dune);
    }

    const shorePoints = Array.from({ length: 34 }, (_, index) => {
      const t = index / 33;
      const x = lerp(-6.1, 6.1, t);
      const z = 1.08 + Math.sin(t * Math.PI * 2.05) * (0.16 + waveEnergy * 0.26);
      return new THREE.Vector3(x, 0.04 + Math.sin(t * Math.PI) * 0.06, z);
    });
    const shoreCurve = new THREE.CatmullRomCurve3(shorePoints);
    const shoreTube = new THREE.Mesh(
      new THREE.TubeGeometry(shoreCurve, 96, 0.052, 10, false),
      new THREE.MeshStandardMaterial({ color: 0xfffbeb, emissive: 0xfffbeb, emissiveIntensity: 0.18, roughness: 0.28 }),
    );
    shoreTube.castShadow = false;
    group.add(shoreTube);

    const foamBands: Array<{
      material: THREE.MeshStandardMaterial;
      mesh: THREE.Mesh;
      phase: number;
      speed: number;
    }> = [];
    for (let row = 0; row < 6; row += 1) {
      const z = -3.5 + row * 0.6;
      const points = Array.from({ length: 40 }, (_, index) => {
        const t = index / 39;
        const x = lerp(-6.6, 6.6, t);
        const shoreBend = Math.sin(t * Math.PI * 2.3 + row * 0.7) * (0.08 + waveEnergy * 0.08);
        const diagonalSet = (t - 0.5) * (0.1 + wind * 0.26);
        return new THREE.Vector3(x, 0.058 + row * 0.006, z + shoreBend + diagonalSet);
      });
      const material = new THREE.MeshStandardMaterial({
        color: 0xfffbeb,
        emissive: 0xe6fbff,
        emissiveIntensity: 0.16,
        opacity: 0.72,
        roughness: 0.4,
        transparent: true,
      });
      const foam = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), 70, 0.014 + row * 0.002, 6, false), material);
      foam.castShadow = false;
      group.add(foam);
      foamBands.push({ material, mesh: foam, phase: row / 6, speed: 0.34 + row * 0.018 });
    }

    const platformHeight = 0.25 + tide * 0.32;
    const woodMaterial = new THREE.MeshStandardMaterial({ color: 0xaa7441, metalness: 0.02, roughness: 0.72 });
    const darkWoodMaterial = new THREE.MeshStandardMaterial({ color: 0x6a4528, roughness: 0.86 });
    const platform = new THREE.Group();
    platform.position.set(-2.85, 0, 1.82);
    group.add(platform);

    const deckBase = new THREE.Mesh(new THREE.BoxGeometry(2.35, 0.12, 1.28), darkWoodMaterial);
    deckBase.position.y = platformHeight;
    deckBase.castShadow = true;
    deckBase.receiveShadow = true;
    platform.add(deckBase);

    for (let index = 0; index < 7; index += 1) {
      const plank = new THREE.Mesh(new THREE.BoxGeometry(0.29, 0.055, 1.2), woodMaterial);
      plank.position.set(-0.95 + index * 0.32, platformHeight + 0.085, 0);
      plank.castShadow = true;
      plank.receiveShadow = true;
      platform.add(plank);
    }

    const postMaterial = new THREE.MeshStandardMaterial({ color: 0x5a371e, roughness: 0.88 });
    [
      [-1.0, -0.47],
      [1.0, -0.47],
      [-1.0, 0.47],
      [1.0, 0.47],
    ].forEach(([x, z]) => {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.065, platformHeight + 0.32, 10), postMaterial);
      post.position.set(x, platformHeight / 2 - 0.1, z);
      post.castShadow = true;
      post.receiveShadow = true;
      platform.add(post);
    });

    const boat = new THREE.Group();
    boat.position.set(-0.36, 0.14, -0.38);
    boat.rotation.y = -0.2 + wind * 0.28;
    group.add(boat);

    const hullShape = new THREE.Shape();
    hullShape.moveTo(-0.9, 0.1);
    hullShape.quadraticCurveTo(-0.54, -0.18, 0, -0.24);
    hullShape.quadraticCurveTo(0.58, -0.18, 0.9, 0.1);
    hullShape.lineTo(0.72, 0.28);
    hullShape.quadraticCurveTo(0, 0.36, -0.72, 0.28);
    hullShape.lineTo(-0.9, 0.1);
    const hull = new THREE.Mesh(
      new THREE.ExtrudeGeometry(hullShape, { bevelEnabled: true, bevelSegments: 4, bevelSize: 0.045, bevelThickness: 0.045, depth: 0.5 }),
      new THREE.MeshStandardMaterial({ color: 0x17211f, metalness: 0.04, roughness: 0.58 }),
    );
    hull.position.set(0, 0.27, -0.25);
    hull.castShadow = true;
    hull.receiveShadow = true;
    boat.add(hull);

    for (let index = 0; index < 3; index += 1) {
      const seat = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.05, 0.46), woodMaterial);
      seat.position.set(-0.35 + index * 0.32, 0.42, 0);
      seat.castShadow = true;
      boat.add(seat);
    }

    const mast = new THREE.Mesh(
      new THREE.CylinderGeometry(0.035, 0.045, 1.9, 12),
      new THREE.MeshStandardMaterial({ color: 0x3c2a1b, roughness: 0.5 }),
    );
    mast.position.set(-0.18, 1.05, 0);
    mast.castShadow = true;
    boat.add(mast);

    const sailBase = geometry.sailBase * 0.2;
    const sailHeight = geometry.sailHeight * 0.23;
    const sailShape = new THREE.Shape();
    sailShape.moveTo(0, 0);
    sailShape.lineTo(sailBase, 0);
    sailShape.lineTo(0, sailHeight);
    sailShape.lineTo(0, 0);
    const sailGeometry = new THREE.ExtrudeGeometry(sailShape, {
      bevelEnabled: true,
      bevelSegments: 2,
      bevelSize: 0.012,
      bevelThickness: 0.01,
      depth: 0.08,
    });
    const sail = new THREE.Mesh(
      sailGeometry,
      new THREE.MeshPhysicalMaterial({ map: sailTexture, metalness: 0.01, roughness: 0.68, side: THREE.DoubleSide }),
    );
    sail.position.set(-0.16, 0.36, 0.07);
    sail.rotation.y = -0.08;
    sail.castShadow = true;
    sail.receiveShadow = true;
    boat.add(sail);

    const boomMaterial = new THREE.MeshStandardMaterial({ color: 0xf4e5b2, roughness: 0.46 });
    boat.add(cylinderBetween(new THREE.Vector3(-0.22, 0.54, 0.02), new THREE.Vector3(sailBase * 0.84, 0.48, 0.05), 0.018, boomMaterial));
    boat.add(cylinderBetween(new THREE.Vector3(-0.2, 1.95, 0), new THREE.Vector3(sailBase * 0.64, 0.5, 0.04), 0.011, boomMaterial, 8));

    const buoyRadius = geometry.buoyRadius * 0.32;
    const buoyHeight = geometry.buoyHeight * 0.32;
    const buoy = new THREE.Mesh(
      new THREE.CylinderGeometry(buoyRadius, buoyRadius * 0.88, buoyHeight, 28),
      new THREE.MeshStandardMaterial({ color: 0xf06f5f, metalness: 0.05, roughness: 0.5 }),
    );
    buoy.position.set(2.6, buoyHeight / 2, -0.55);
    buoy.castShadow = true;
    buoy.receiveShadow = true;
    group.add(buoy);

    const buoyStripeMaterial = new THREE.MeshStandardMaterial({ color: 0x7c2e27, roughness: 0.65 });
    for (let index = 0; index < 14; index += 1) {
      const angle = (index / 14) * Math.PI * 2;
      const x = Math.cos(angle) * buoyRadius * 0.92;
      const z = Math.sin(angle) * buoyRadius * 0.92;
      const stripe = cylinderBetween(
        new THREE.Vector3(x, -buoyHeight * 0.43, z),
        new THREE.Vector3(x, buoyHeight * 0.43, z),
        0.006,
        buoyStripeMaterial,
        5,
      );
      stripe.castShadow = false;
      buoy.add(stripe);
    }

    const buoyRing = new THREE.Mesh(
      new THREE.TorusGeometry(buoyRadius * 1.15, 0.025, 8, 28),
      new THREE.MeshStandardMaterial({ color: 0xfff8df, roughness: 0.32 }),
    );
    buoyRing.position.copy(buoy.position);
    buoyRing.position.y += buoyHeight * 0.18;
    buoyRing.rotation.x = Math.PI / 2;
    buoyRing.castShadow = true;
    group.add(buoyRing);

    const ropeMaterial = new THREE.MeshStandardMaterial({ color: 0xf0e3bc, roughness: 0.78 });
    const dockRope = new THREE.Mesh(
      new THREE.TubeGeometry(
        new THREE.CatmullRomCurve3([
          new THREE.Vector3(-1.85, platformHeight + 0.16, 1.34),
          new THREE.Vector3(-1.08, 0.24, 0.44),
          new THREE.Vector3(-0.72, 0.28, -0.15),
        ]),
        44,
        0.018,
        8,
        false,
      ),
      ropeMaterial,
    );
    dockRope.castShadow = true;
    group.add(dockRope);

    const resize = () => {
      const rect = host.getBoundingClientRect();
      const width = Math.max(320, rect.width);
      const height = Math.max(300, rect.height);
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
      renderer.setSize(width, height, false);
    };

    const observer = new ResizeObserver(resize);
    observer.observe(host);
    resize();

    let animationFrame = 0;
    const startedAt = window.performance.now();
    const positions = oceanGeometry.attributes.position as THREE.BufferAttribute;
    const animate = () => {
      const time = motionEnabled ? ((window.performance.now() - startedAt) / 1000) * motionSpeed : 0;

      for (let index = 0; index < positions.count; index += 1) {
        const x = positions.getX(index);
        const y = positions.getY(index);
        const shorewardWave = Math.sin(y * 2.15 + time * 2.5 + Math.sin(x * 0.32) * 0.72) * (0.045 + waveEnergy * 0.18);
        const crossChop = Math.cos(x * 0.72 + y * 0.24 - time * (0.75 + wind)) * (0.016 + wind * 0.055);
        const shorePush = Math.max(0, (y + 1.3) / 3.8) * (0.02 + waveEnergy * 0.035);
        const wave = shorewardWave + crossChop + shorePush;
        positions.setZ(index, wave);
      }
      positions.needsUpdate = true;
      oceanGeometry.computeVertexNormals();

      foamBands.forEach((band) => {
        const progress = (band.phase + time * band.speed) % 1;
        const incomingZ = lerp(-0.15, 3.15, progress);
        const breakPulse = Math.sin(progress * Math.PI);
        band.mesh.position.z = incomingZ;
        band.mesh.position.y = breakPulse * (0.018 + waveEnergy * 0.055);
        band.mesh.scale.y = lerp(0.72, 1.22, breakPulse);
        band.material.opacity = Math.max(0.16, Math.sin(progress * Math.PI) * 0.82);
      });

      if (motionEnabled) {
        group.rotation.y = Math.sin(time * 0.24) * 0.16;
        boat.position.y = 0.12 + Math.sin(time * 1.7) * (0.03 + waveEnergy * 0.08);
        buoy.position.y = buoyHeight / 2 + Math.sin(time * 2.1 + 1.4) * 0.08;
        buoyRing.position.y = buoy.position.y + buoyHeight * 0.18;
      }

      renderer.render(scene, camera);
      animationFrame = window.requestAnimationFrame(animate);
    };
    animate();

    return () => {
      observer.disconnect();
      window.cancelAnimationFrame(animationFrame);
      scene.traverse((child) => {
        const mesh = child as THREE.Mesh;
        mesh.geometry?.dispose();
        const material = mesh.material;

        if (Array.isArray(material)) {
          material.forEach((item) => item.dispose());
        } else {
          material?.dispose();
        }
      });
      disposableTextures.forEach((texture) => texture.dispose());
      renderer.dispose();
      renderer.domElement.remove();
    };
  }, [geometry.buoyHeight, geometry.buoyRadius, geometry.sailBase, geometry.sailHeight, motionEnabled, motionSpeed, tide, waveEnergy, wind]);

  return (
    <div className={className} ref={hostRef}>
      <div className="sea-three-labels" aria-hidden="true">
        <span>triangular prism sail</span>
        <span>cylinder buoy</span>
        <span>rectangular prism dock</span>
      </div>
    </div>
  );
}

function GeometrySketch({ geometry }: { geometry: GeometrySummary }) {
  return (
    <svg className="sea-geometry-sketch" role="img" viewBox="0 0 460 290">
      <title>Geometry sketch of the sail and shoreline measurements</title>
      <defs>
        <linearGradient id="sea-sail-sketch" x1="0" x2="1" y1="0" y2="1">
          <stop offset="0%" stopColor="#ffffff" />
          <stop offset="100%" stopColor="#aee3d7" />
        </linearGradient>
      </defs>
      <path className="sea-sketch-bg" d="M18 236 Q 122 180 220 220 Q 332 266 442 204 L442 286 L18 286 Z" />
      <path className="sea-sketch-shore" d="M18 236 Q 122 180 220 220 Q 332 266 442 204" />
      <polygon className="sea-sketch-sail" points="94,218 326,218 94,54" />
      <polyline className="sea-sketch-prism" points="326,218 362,194 130,30 94,54" />
      <line className="sea-sketch-edge" x1="94" x2="130" y1="218" y2="194" />
      <line className="sea-sketch-edge" x1="130" x2="362" y1="194" y2="194" />
      <path className="sea-sketch-angle" d="M132 218 A38 38 0 0 0 118 189" />
      <line className="sea-sketch-measure" x1="94" x2="326" y1="232" y2="232" />
      <line className="sea-sketch-measure" x1="80" x2="80" y1="54" y2="218" />
      <circle className="sea-sketch-point" cx="94" cy="218" r="6" />
      <circle className="sea-sketch-point" cx="326" cy="218" r="6" />
      <circle className="sea-sketch-point" cx="94" cy="54" r="6" />
      <text x="190" y="254">
        base {geometry.sailBase.toFixed(1)}
      </text>
      <text x="10" y="142" transform="rotate(-90 10 142)">
        height {geometry.sailHeight.toFixed(1)}
      </text>
      <text x="136" y="188">
        {geometry.sailAngle.toFixed(0)} deg
      </text>
      <text x="246" y="78">
        prism depth
      </text>
      <text x="244" y="166">
        area {geometry.sailArea.toFixed(1)} sq u
      </text>
    </svg>
  );
}

function GeometryHarborLab({
  geometry,
  motionEnabled,
  motionSpeed,
  tide,
  waveEnergy,
  wind,
}: {
  geometry: GeometrySummary;
  motionEnabled: boolean;
  motionSpeed: number;
  tide: number;
  waveEnergy: number;
  wind: number;
}) {
  return (
    <section className="sea-geometry-lab" aria-label="Amplify geometry and 3D lab">
      <div className="sea-geometry-scene-copy">
        <div className="sea-card-heading">
          <Box aria-hidden="true" size={24} />
          <span>Amplify Geometry + 3D</span>
        </div>
        <h2>Turn the coast into measurable shapes.</h2>
        <p>
          The 2D sail triangle becomes a 3D triangular prism, buoy data becomes a cylinder, and the shoreline curve becomes an
          approximated arc length.
        </p>
      </div>

      <ThreeCoastModel
        geometry={geometry}
        motionEnabled={motionEnabled}
        motionSpeed={motionSpeed}
        tide={tide}
        waveEnergy={waveEnergy}
        wind={wind}
      />

      <div className="sea-geometry-tools">
        <GeometrySketch geometry={geometry} />
        <div className="sea-geometry-metrics">
          <div>
            <Triangle aria-hidden="true" size={20} />
            <span>sail area</span>
            <strong>{geometry.sailArea.toFixed(1)} sq u</strong>
          </div>
          <div>
            <Ruler aria-hidden="true" size={20} />
            <span>sail perimeter</span>
            <strong>{geometry.sailPerimeter.toFixed(1)} u</strong>
          </div>
          <div>
            <DraftingCompass aria-hidden="true" size={20} />
            <span>mast angle</span>
            <strong>{geometry.sailAngle.toFixed(0)} deg</strong>
          </div>
          <div>
            <Waves aria-hidden="true" size={20} />
            <span>shore arc</span>
            <strong>{geometry.shoreArc.toFixed(2)} u</strong>
          </div>
          <div>
            <Box aria-hidden="true" size={20} />
            <span>sail prism volume</span>
            <strong>{geometry.sailPrismVolume.toFixed(1)} cu u</strong>
          </div>
          <div>
            <Database aria-hidden="true" size={20} />
            <span>buoy cylinder volume</span>
            <strong>{geometry.buoyVolume.toFixed(1)} cu u</strong>
          </div>
        </div>
      </div>

      <article className="sea-geometry-prompt">
        <span>geometry investigation</span>
        <strong>Which measurement changes fastest when you raise wave curvature: shoreline arc length, sail volume, or buoy volume?</strong>
        <p>Use the live measurements to make a claim, then support it with a comparison of two different coast settings.</p>
      </article>
    </section>
  );
}

function buildAmplifyNativeRecipe(options: SeascapeOptions, geometry: GeometrySummary, summary: WaveDataSummary) {
  const polypadData = buildPolypadExport(options, geometry, summary);

  return {
    kind: "quadratic-coast-amplify-native-recipe",
    updated: "2026-05-01",
    importRealityCheck:
      "Amplify Activity Builder imports saved Polypad URLs, not raw JSON files. Use this as a native tile reconstruction recipe or with the Polypad JavaScript API.",
    polypadData,
    amplifyPolypadWorkflow: {
      whatImportsDirectly:
        "A saved Polypad URL imports into Activity Builder. The exported PNG imports as an image tile inside Polypad. The JSON recipe is a reconstruction guide, not an Activity Builder upload file.",
      exactBuildGoal:
        "Use the 2D PNG as the fixed visual background, then place native Polypad equation, geometry, measuring, number, probability, and chart tiles on top so students can manipulate the math.",
      activityBuilderImport:
        "After saving the rebuilt Polypad, copy its polypad.amplify.com URL. In Activity Builder, add a Polypad component, click inside the blank Polypad, and paste the URL with CMD-V or CTRL-V.",
      studentExperience:
        "Students should see the coast as a stable background and work with movable native tiles for the sail, dock, buoy, equations, measurement tools, and probability evidence.",
    },
    teacherBuildOrder: [
      "Create a new Polypad and set the canvas to fixed 16 x 12 for fullscreen Activity Builder use.",
      "Upload quadratic-coast-2d-background.png as an image, send it to the back, and lock it.",
      "Add the equation tiles, wave/shore strokes, polygon sail, dock rectangle, buoy circle, ruler, protractor, and number cards from polypadData.",
      "Use Authoring Mode to keep image movement disabled while leaving geometry, measuring, algebra, probability, and charts available.",
      "Save the Polypad, copy its URL, then paste that URL into an Activity Builder Polypad component.",
    ],
    nativeTileMap: [
      { purpose: "background art", source: "quadratic-coast-2d-background.png", polypadTile: "image tile, locked, back layer" },
      { purpose: "wave model", source: "polypadData.strokes.wave", polypadTile: "pen/marker stroke" },
      { purpose: "shoreline model", source: "polypadData.strokes.shoreline", polypadTile: "pen stroke" },
      { purpose: "quadratic equations", source: "waveEquation and shoreEquation", polypadTile: "equation tiles" },
      { purpose: "sail geometry", source: "sailTriangle", polypadTile: "polygon tile" },
      { purpose: "dock geometry", source: "dock", polypadTile: "rectangle tile" },
      { purpose: "buoy geometry", source: "buoy", polypadTile: "circle tile" },
      { purpose: "measurement tools", source: "ruler and protractor", polypadTile: "ruler and protractor tiles" },
      { purpose: "probability/data", source: "meanCard and surgeCard", polypadTile: "number cards plus chart/probability sidebar" },
    ],
    controls: options,
    geometry,
    probability: summary,
  };
}

function buildTeacherChecklistHtml(
  options: SeascapeOptions,
  geometry: GeometrySummary,
  summary: WaveDataSummary,
  visuals: { threeD?: string; twoD?: string },
) {
  const controls = [
    ["Wave curvature", options.waveEnergy],
    ["Cloud parabolas", options.cloudCover],
    ["Wind drift", options.wind],
    ["Tide line", options.tide],
    ["Sun path", options.sun],
  ];

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Quadratic Coast Amplify Import Checklist</title>
  <style>
    :root { color: #17211f; font-family: Inter, Arial, sans-serif; }
    body { background: #eef6f3; margin: 0; padding: 28px; }
    main { background: #fff; border: 1px solid #cfdbd6; border-radius: 12px; margin: 0 auto; max-width: 1040px; padding: 28px; }
    h1 { font-size: 42px; line-height: .95; margin: 0 0 10px; }
    h2 { border-top: 1px solid #dce6e2; margin-top: 26px; padding-top: 20px; }
    p, li { color: #4f625d; font-size: 16px; line-height: 1.55; }
    .grid { display: grid; gap: 16px; grid-template-columns: repeat(2, minmax(0, 1fr)); }
    .card { background: #f8fbfa; border: 1px solid #dce6e2; border-radius: 10px; padding: 16px; }
    img { border: 1px solid #cfdbd6; border-radius: 10px; display: block; max-width: 100%; }
    table { border-collapse: collapse; width: 100%; }
    td, th { border: 1px solid #dce6e2; padding: 10px; text-align: left; }
    th { background: #17211f; color: #fff; }
    strong { color: #17211f; }
    @media print { body { background: #fff; padding: 0; } main { border: 0; } }
  </style>
</head>
<body>
  <main>
    <p><strong>Amplify Polypad Import Pack</strong></p>
    <h1>Quadratic Coast Polypad</h1>
    <p>Use this checklist to rebuild the generated seascape as a native Amplify Polypad activity.</p>

    <section class="grid">
      ${visuals.twoD ? `<figure class="card"><img alt="2D Quadratic Coast background" src="${visuals.twoD}" /><figcaption>2D background PNG to upload and lock in Polypad.</figcaption></figure>` : ""}
      ${visuals.threeD ? `<figure class="card"><img alt="3D Quadratic Coast reference" src="${visuals.threeD}" /><figcaption>3D reference PNG for teacher-facing preview or instruction slide.</figcaption></figure>` : ""}
    </section>

    <h2>What Can Be Imported Exactly</h2>
    <p><strong>Activity Builder imports a saved Polypad URL.</strong> It does not import this local Next.js page, the live Three.js animation, or a raw JSON file as a teacher upload. To make this work inside Amplify, first rebuild the activity as a native Polypad, save it, then paste the saved Polypad URL into Activity Builder.</p>
    <p><strong>The exact visual can be preserved</strong> by uploading the exported 2D PNG as a locked background image. The student interaction should be rebuilt with native Polypad objects: equation tiles, polygons, rectangles, circles, measuring tools, number cards, probability tools, and chart tools.</p>

    <h2>Detailed Build Steps</h2>
    <ol>
      <li>Open <strong>polypad.amplify.com/p</strong> and sign in.</li>
      <li>Create a new Polypad and use a fixed canvas. For a fullscreen Activity Builder Polypad, use a 16 x 12 style layout. For a partial-screen Polypad, use 16 x 16 if it will share the screen with other components.</li>
      <li>Upload <strong>quadratic-coast-2d-background.png</strong> as an image tile. Resize it to fill the canvas.</li>
      <li>Send the image to the back layer and lock it so students do not accidentally move or delete the scene.</li>
      <li>Add native equation tiles for the wave, cloud, and shoreline quadratic models. Place them in a visible equation area or along the bottom edge.</li>
      <li>Add the native geometry layer: sail polygon, dock rectangle, buoy circle, ruler, protractor, and optional 3D solids or polyhedron tiles for discussion.</li>
      <li>Add the native data layer: number cards for sample count, mean, surge count, and probability. Use chart/probability tools if students need to collect or compare data.</li>
      <li>Enter Authoring Mode and decide what students may move. Usually lock the image, leave math tiles movable, keep measuring tools available, and restrict unrelated sidebar categories.</li>
      <li>Preview the activity as a student. Confirm students can move the math tiles, measure the sail, inspect equations, and use probability/data evidence.</li>
      <li>Save the Polypad. Copy the saved Polypad URL.</li>
      <li>Open your Amplify/Desmos Activity Builder activity. Add a Polypad component, click inside the blank Polypad, then paste the saved Polypad URL with <strong>CMD-V</strong> or <strong>CTRL-V</strong>.</li>
    </ol>

    <h2>Recommended Student Task</h2>
    <ol>
      <li>Identify one quadratic feature in the coast, such as a wave crest, cloud dome, or shoreline curve.</li>
      <li>Use the equation tiles to explain what the coefficient, vertex, and translation do visually.</li>
      <li>Measure the sail triangle with the ruler and protractor, then calculate or verify its area.</li>
      <li>Use the probability cards or chart tools to make a claim about high-wave events.</li>
      <li>Write a short explanation connecting the visual model, geometry evidence, and probability evidence.</li>
    </ol>

    <h2>Troubleshooting</h2>
    <table>
      <thead><tr><th>Issue</th><th>Fix</th></tr></thead>
      <tbody>
        <tr><td>The image will not upload.</td><td>Make sure you are signed in, refresh Polypad, and use the exported PNG file.</td></tr>
        <tr><td>Students can move the whole scene.</td><td>Select the image tile, send it to the back, then lock it in Authoring Mode.</td></tr>
        <tr><td>The Activity Builder paste does not work.</td><td>Make sure you copied the saved Polypad URL, clicked inside the blank Polypad component, then used CMD-V or CTRL-V.</td></tr>
        <tr><td>The JSON file does not import in Activity Builder.</td><td>That is expected. Use it as a recipe or with the Polypad JavaScript API, not as an Activity Builder upload.</td></tr>
      </tbody>
    </table>

    <h2>Control Values</h2>
    <table>
      <thead><tr><th>Control</th><th>Value</th></tr></thead>
      <tbody>
        ${controls.map(([label, value]) => `<tr><td>${label}</td><td>${Number(value).toFixed(2)}</td></tr>`).join("")}
      </tbody>
    </table>

    <h2>Native Tile Targets</h2>
    <table>
      <thead><tr><th>Concept</th><th>Native Polypad Tile</th><th>Measurement</th></tr></thead>
      <tbody>
        <tr><td>Wave crest</td><td>Equation + marker stroke</td><td>y = ${(-(0.14 + options.waveEnergy * 0.42)).toFixed(2)}(x - h)^2 + k</td></tr>
        <tr><td>Shoreline</td><td>Equation + pen stroke</td><td>arc length approx ${geometry.shoreArc.toFixed(2)} units</td></tr>
        <tr><td>Sail</td><td>Polygon + ruler + protractor</td><td>area ${geometry.sailArea.toFixed(1)} sq u, angle ${geometry.sailAngle.toFixed(0)} deg</td></tr>
        <tr><td>Buoy</td><td>Circle + number card</td><td>radius ${geometry.buoyRadius.toFixed(2)}, cylinder volume ${geometry.buoyVolume.toFixed(1)} cu u</td></tr>
        <tr><td>Probability</td><td>Number cards + chart tools</td><td>P(high wave) = ${summary.eventCount}/${summary.sampleCount} = ${formatPercent(summary.eventProbability)}</td></tr>
      </tbody>
    </table>

    <h2>Student Prompt</h2>
    <p>Manipulate the native tiles and measurements to explain how changing a quadratic coefficient or vertex changes the coast. Support your claim with geometry measurements and probability evidence.</p>
  </main>
</body>
</html>`;
}

export function AmplifyImportPack() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [waveEnergy, setWaveEnergy] = useState(0.58);
  const [cloudCover, setCloudCover] = useState(0.58);
  const [wind, setWind] = useState(0.44);
  const [tide, setTide] = useState(0.48);
  const [sun, setSun] = useState(0.25);
  const [seed, setSeed] = useState(4412);
  const [palette, setPalette] = useState<PaletteName>("morning");
  const [motionEnabled, setMotionEnabled] = useState(true);
  const [motionSpeed, setMotionSpeed] = useState(0.58);
  const [exportMessage, setExportMessage] = useState("");
  const eventThreshold = 0.64;
  const options = useMemo(
    () => ({ cloudCover, palette, seed, sun, tide, waveEnergy, wind }),
    [cloudCover, palette, seed, sun, tide, waveEnergy, wind],
  );
  const waveSamples = useMemo(() => buildWaveSamples(options), [options]);
  const dataSummary = useMemo(
    () => summarizeWaveSamples(waveSamples, eventThreshold, cloudCover),
    [cloudCover, waveSamples],
  );
  const geometrySummary = useMemo(() => buildGeometrySummary(options, dataSummary), [dataSummary, options]);

  useEffect(() => {
    const canvas = canvasRef.current;

    if (!canvas) {
      return;
    }

    let animationFrame = 0;
    const render = (timestamp = 0) => {
      drawSeascape(canvas, options, motionEnabled ? (timestamp / 1000) * motionSpeed : 0);
    };
    const animate = (timestamp: number) => {
      render(timestamp);
      animationFrame = window.requestAnimationFrame(animate);
    };
    const shell = canvas.parentElement;
    const observer = new ResizeObserver(() => render(window.performance.now()));

    if (shell) {
      observer.observe(shell);
    }

    render();

    if (motionEnabled) {
      animationFrame = window.requestAnimationFrame(animate);
    }

    return () => {
      observer.disconnect();

      if (animationFrame) {
        window.cancelAnimationFrame(animationFrame);
      }
    };
  }, [motionEnabled, motionSpeed, options]);

  const announceExport = (message: string) => {
    setExportMessage(message);
    window.setTimeout(() => setExportMessage(""), 2800);
  };

  const exportTwoDBackground = () => {
    const canvas = canvasRef.current;

    if (!canvas) {
      announceExport("2D preview is still rendering.");
      return;
    }

    downloadDataUrl("quadratic-coast-2d-background.png", canvas.toDataURL("image/png"));
    announceExport("Exported 2D background PNG.");
  };

  const exportThreeDPreview = () => {
    const canvas = document.querySelector(".import-pack-three-scene canvas") as HTMLCanvasElement | null;

    if (!canvas) {
      announceExport("3D preview is still rendering.");
      return;
    }

    downloadDataUrl("quadratic-coast-3d-reference.png", canvas.toDataURL("image/png"));
    announceExport("Exported 3D reference PNG.");
  };

  const exportNativeRecipe = () => {
    const recipe = buildAmplifyNativeRecipe(options, geometrySummary, dataSummary);
    downloadTextFile("quadratic-coast-amplify-native-recipe.json", JSON.stringify(recipe, null, 2), "application/json");
    announceExport("Exported native Polypad JSON recipe.");
  };

  const exportTeacherChecklist = () => {
    const twoD = canvasRef.current?.toDataURL("image/png");
    const threeD = (document.querySelector(".import-pack-three-scene canvas") as HTMLCanvasElement | null)?.toDataURL("image/png");
    const html = buildTeacherChecklistHtml(options, geometrySummary, dataSummary, { threeD, twoD });
    downloadTextFile("quadratic-coast-amplify-checklist.html", html, "text/html");
    announceExport("Exported teacher checklist HTML.");
  };

  const reset = () => {
    setWaveEnergy(0.58);
    setCloudCover(0.58);
    setWind(0.44);
    setTide(0.48);
    setSun(0.25);
    setSeed(4412);
    setPalette("morning");
    setMotionEnabled(true);
    setMotionSpeed(0.58);
  };

  return (
    <main className="import-pack-page">
      <aside className="import-pack-dock" aria-label="Amplify import pack controls">
        <div className="sea-brand">
          <Download aria-hidden="true" size={25} />
          <div>
            <span>Amplify Import Pack</span>
            <strong>assets, recipe, and checklist</strong>
          </div>
        </div>

        <div className="sea-formula">
          <span>target workflow</span>
          <strong>Export visuals, rebuild with native Polypad tiles, save, paste URL into Activity Builder.</strong>
        </div>

        <SeaSlider label="wave curvature" max={1} min={0} onChange={setWaveEnergy} step={0.02} value={waveEnergy} />
        <SeaSlider label="cloud parabolas" max={1} min={0} onChange={setCloudCover} step={0.02} value={cloudCover} />
        <SeaSlider label="wind drift" max={1} min={0} onChange={setWind} step={0.02} value={wind} />
        <SeaSlider label="tide line" max={1} min={0} onChange={setTide} step={0.02} value={tide} />
        <SeaSlider label="sun path" max={1} min={0} onChange={setSun} step={0.02} value={sun} />
        <SeaSlider label="motion speed" max={1.5} min={0.1} onChange={setMotionSpeed} step={0.05} value={motionSpeed} />

        <button className="sea-motion-toggle" onClick={() => setMotionEnabled((current) => !current)} type="button">
          {motionEnabled ? <Pause aria-hidden="true" size={18} /> : <Play aria-hidden="true" size={18} />}
          {motionEnabled ? "Pause preview" : "Play preview"}
        </button>

        <div className="sea-palettes" aria-label="Color palette">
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

        <div className="sea-actions">
          <button onClick={() => setSeed((current) => current + 137)} type="button">
            <Shuffle aria-hidden="true" size={18} />
            New coast
          </button>
          <button onClick={reset} type="button">
            <RotateCcw aria-hidden="true" size={18} />
            Reset
          </button>
        </div>

        <nav className="sea-links" aria-label="Other pages">
          <Link href="/seascape">Seascape</Link>
          <Link href="/amplify">Amplify</Link>
          <Link href="/studio">Studio</Link>
        </nav>
      </aside>

      <section className="import-pack-workspace" aria-labelledby="import-pack-title">
        <header className="import-pack-header">
          <div>
            <p className="eyebrow">amplify classroom handoff</p>
            <h1 id="import-pack-title">Build the Exact Polypad Submission Pack</h1>
          </div>
          <div className="import-pack-status" aria-live="polite">
            {exportMessage || "Ready to export classroom assets."}
          </div>
        </header>

        <section className="import-pack-export-grid" aria-label="Export actions">
          <button onClick={exportTwoDBackground} type="button">
            <ImageIcon aria-hidden="true" size={22} />
            <span>2D background PNG</span>
            <small>Upload and lock inside Polypad.</small>
          </button>
          <button onClick={exportThreeDPreview} type="button">
            <Box aria-hidden="true" size={22} />
            <span>3D reference PNG</span>
            <small>Use as a teacher preview or instruction visual.</small>
          </button>
          <button onClick={exportNativeRecipe} type="button">
            <Database aria-hidden="true" size={22} />
            <span>Native JSON recipe</span>
            <small>Tile, stroke, equation, data, and geometry map.</small>
          </button>
          <button onClick={exportTeacherChecklist} type="button">
            <Ruler aria-hidden="true" size={22} />
            <span>Teacher checklist HTML</span>
            <small>Print-ready steps with embedded visuals.</small>
          </button>
        </section>

        <section className="import-pack-guide" aria-label="Detailed Amplify Polypad setup">
          <article className="import-pack-guide-card primary">
            <span>important</span>
            <h2>How this becomes an Amplify Polypad</h2>
            <p>
              Amplify Activity Builder imports a saved Polypad URL. It does not import the live Next.js page, the animated Three.js
              scene, or a raw JSON file as a teacher upload.
            </p>
            <p>
              The reliable classroom version is a native Polypad: use the exported 2D image as a locked background, then rebuild the
              manipulatives with Polypad tiles students can move, measure, and edit.
            </p>
          </article>

          <article className="import-pack-guide-card">
            <span>inside polypad</span>
            <h3>Build the native canvas</h3>
            <ol>
              <li>
                Open <code>polypad.amplify.com/p</code> and sign in.
              </li>
              <li>Create a new Polypad with a fixed canvas.</li>
              <li>
                Upload <code>quadratic-coast-2d-background.png</code> as an image.
              </li>
              <li>Resize it to fill the canvas, send it to the back, and lock it.</li>
              <li>Add equation, polygon, rectangle, circle, ruler, protractor, number card, probability, and chart tiles.</li>
            </ol>
          </article>

          <article className="import-pack-guide-card">
            <span>inside activity builder</span>
            <h3>Import the saved Polypad</h3>
            <ol>
              <li>Save the rebuilt Polypad in your Amplify Polypad library.</li>
              <li>Copy the saved Polypad URL.</li>
              <li>Open your Amplify/Desmos Activity Builder activity.</li>
              <li>Add a Polypad component to the screen.</li>
              <li>
                Click inside the blank Polypad and paste the saved URL with <code>CMD-V</code> or <code>CTRL-V</code>.
              </li>
            </ol>
          </article>

          <article className="import-pack-guide-card">
            <span>student setup</span>
            <h3>What students should use</h3>
            <ul>
              <li>Move native tiles, not the background image.</li>
              <li>Measure the sail polygon with ruler and protractor tools.</li>
              <li>Use equation tiles to explain the quadratic curves.</li>
              <li>Use number cards and charts to support a probability claim.</li>
              <li>Compare two coast settings and justify which one has stronger wave evidence.</li>
            </ul>
          </article>
        </section>

        <section className="import-pack-preview-grid" aria-label="Live asset previews">
          <article className="import-pack-preview">
            <div className="sea-card-heading">
              <ImageIcon aria-hidden="true" size={21} />
              <span>student polypad background</span>
            </div>
            <div className="import-pack-canvas-shell">
              <canvas ref={canvasRef} />
            </div>
          </article>

          <article className="import-pack-preview">
            <div className="sea-card-heading">
              <Box aria-hidden="true" size={21} />
              <span>3D teacher reference</span>
            </div>
            <ThreeCoastModel
              className="sea-three-scene import-pack-three-scene"
              geometry={geometrySummary}
              motionEnabled={motionEnabled}
              motionSpeed={motionSpeed}
              tide={tide}
              waveEnergy={waveEnergy}
              wind={wind}
            />
          </article>
        </section>

        <section className="import-pack-steps" aria-label="Amplify Activity Builder workflow">
          <article>
            <span>1</span>
            <strong>Upload the background</strong>
            <p>Use the exported 2D PNG as an image tile in Polypad, send it to the back, then lock it.</p>
          </article>
          <article>
            <span>2</span>
            <strong>Add native manipulatives</strong>
            <p>Rebuild the sail, dock, buoy, measurements, probability cards, and equations with native Polypad tiles.</p>
          </article>
          <article>
            <span>3</span>
            <strong>Save and paste URL</strong>
            <p>Save the Polypad, copy the Polypad URL, add a Polypad component in Activity Builder, and paste the URL.</p>
          </article>
        </section>

        <section className="import-pack-data" aria-label="Current recipe summary">
          <div>
            <Triangle aria-hidden="true" size={22} />
            <span>sail area</span>
            <strong>{geometrySummary.sailArea.toFixed(1)} sq u</strong>
          </div>
          <div>
            <Waves aria-hidden="true" size={22} />
            <span>shore arc</span>
            <strong>{geometrySummary.shoreArc.toFixed(2)} u</strong>
          </div>
          <div>
            <Database aria-hidden="true" size={22} />
            <span>high wave probability</span>
            <strong>{formatPercent(dataSummary.eventProbability)}</strong>
          </div>
          <div>
            <Box aria-hidden="true" size={22} />
            <span>3D volume reference</span>
            <strong>{geometrySummary.sailPrismVolume.toFixed(1)} cu u</strong>
          </div>
        </section>
      </section>
    </main>
  );
}

export function SeascapeGenerator() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const overlayRef = useRef<SVGSVGElement | null>(null);
  const [waveEnergy, setWaveEnergy] = useState(0.58);
  const [cloudCover, setCloudCover] = useState(0.58);
  const [wind, setWind] = useState(0.44);
  const [tide, setTide] = useState(0.48);
  const [sun, setSun] = useState(0.25);
  const [seed, setSeed] = useState(4412);
  const [palette, setPalette] = useState<PaletteName>("morning");
  const [dragging, setDragging] = useState<DragHandle | null>(null);
  const [motionEnabled, setMotionEnabled] = useState(true);
  const [motionSpeed, setMotionSpeed] = useState(0.58);
  const [eventThreshold, setEventThreshold] = useState(0.64);
  const [viewMode, setViewMode] = useState<ViewMode>("twoD");
  const [exportMessage, setExportMessage] = useState("");
  const options = useMemo(
    () => ({ cloudCover, palette, seed, sun, tide, waveEnergy, wind }),
    [cloudCover, palette, seed, sun, tide, waveEnergy, wind],
  );
  const metrics = stageMetrics({ sun, tide, waveEnergy });
  const wavePath = quadraticWavePath(metrics.width, metrics.waveY, metrics.waveControlY);
  const shorePath = shorelinePath(metrics.width, metrics.shore, waveEnergy);
  const cloudGuideScale = lerp(0.72, 1.35, cloudCover);
  const waveCoefficient = -(0.14 + waveEnergy * 0.42);
  const shoreCoefficient = 0.04 + tide * 0.08;
  const waveSamples = useMemo(() => buildWaveSamples(options), [options]);
  const dataSummary = useMemo(
    () => summarizeWaveSamples(waveSamples, eventThreshold, cloudCover),
    [cloudCover, eventThreshold, waveSamples],
  );
  const geometrySummary = useMemo(() => buildGeometrySummary(options, dataSummary), [dataSummary, options]);

  useEffect(() => {
    const canvas = canvasRef.current;

    if (!canvas) {
      return;
    }

    let animationFrame = 0;
    const render = (timestamp = 0) => {
      drawSeascape(canvas, options, motionEnabled ? (timestamp / 1000) * motionSpeed : 0);
    };
    const animate = (timestamp: number) => {
      render(timestamp);
      animationFrame = window.requestAnimationFrame(animate);
    };

    render();

    const observer = new ResizeObserver(() => render(window.performance.now()));
    const shell = canvas.parentElement;

    if (shell) {
      observer.observe(shell);
    }

    if (motionEnabled) {
      animationFrame = window.requestAnimationFrame(animate);
    }

    return () => {
      observer.disconnect();
      if (animationFrame) {
        window.cancelAnimationFrame(animationFrame);
      }
    };
  }, [motionEnabled, motionSpeed, options, viewMode]);

  const reset = () => {
    setWaveEnergy(0.58);
    setCloudCover(0.58);
    setWind(0.44);
    setTide(0.48);
    setSun(0.25);
    setSeed(4412);
    setPalette("morning");
    setMotionEnabled(true);
    setMotionSpeed(0.58);
    setEventThreshold(0.64);
    setViewMode("twoD");
    setExportMessage("");
  };

  const updateFromPointer = (event: ReactPointerEvent<SVGSVGElement>) => {
    if (!dragging || !overlayRef.current) {
      return;
    }

    const clampUnit = (value: number) => Math.min(1, Math.max(0, value));
    const rect = overlayRef.current.getBoundingClientRect();
    const x = ((event.clientX - rect.left) / rect.width) * metrics.width;
    const y = ((event.clientY - rect.top) / rect.height) * metrics.height;

    if (dragging === "sun") {
      setSun(clampUnit(inverseLerp(metrics.width * 0.18, metrics.width * 0.82, x)));
      return;
    }

    if (dragging === "shore") {
      setTide(clampUnit(inverseLerp(metrics.height * 0.68, metrics.height * 0.77, y)));
      return;
    }

    if (dragging === "wave") {
      setWaveEnergy(clampUnit(inverseLerp(28, 92, metrics.waveY - y)));
      return;
    }

    setCloudCover(clampUnit(inverseLerp(metrics.height * 0.38, metrics.height * 0.11, y)));
  };

  const beginDrag = (handle: DragHandle, event: ReactPointerEvent<SVGGElement>) => {
    event.preventDefault();
    overlayRef.current?.setPointerCapture(event.pointerId);
    setDragging(handle);
  };

  const stopDrag = (event: ReactPointerEvent<SVGSVGElement>) => {
    if (dragging) {
      overlayRef.current?.releasePointerCapture(event.pointerId);
    }
    setDragging(null);
  };

  const announceExport = (message: string) => {
    setExportMessage(message);
    window.setTimeout(() => setExportMessage(""), 2600);
  };

  const exportCurrentViewPng = () => {
    const canvas =
      viewMode === "twoD"
        ? canvasRef.current
        : (document.querySelector(".sea-main-three-scene canvas") as HTMLCanvasElement | null);

    if (!canvas) {
      announceExport("Switch to the view before exporting.");
      return;
    }

    downloadDataUrl(`quadratic-coast-${viewMode === "twoD" ? "2d" : "3d"}.png`, canvas.toDataURL("image/png"));
    announceExport(`Exported ${viewMode === "twoD" ? "2D" : "3D"} PNG.`);
  };

  const exportPolypadJson = () => {
    const data = buildPolypadExport(options, geometrySummary, dataSummary);
    downloadTextFile("quadratic-coast-polypad.json", JSON.stringify(data, null, 2), "application/json");
    announceExport("Exported Polypad JSON.");
  };

  return (
    <main className="sea-page">
      <aside className="sea-dock" aria-label="Seascape generator controls">
        <div className="sea-brand">
          <Waves aria-hidden="true" size={25} />
          <div>
            <span>Quadratic Coast Polypad</span>
            <strong>parabolas as clouds, waves, and shore</strong>
          </div>
        </div>

        <div className="sea-formula">
          <span>quadratic recipe</span>
          <strong>y = a(x - h)^2 + k, repeated across sea and sky</strong>
        </div>

        <fieldset className="sea-view-toggle">
          <legend>view</legend>
          <label className={viewMode === "twoD" ? "active" : ""}>
            <input checked={viewMode === "twoD"} name="sea-view" onChange={() => setViewMode("twoD")} type="radio" />
            <ImageIcon aria-hidden="true" size={18} />
            2D polypad
          </label>
          <label className={viewMode === "threeD" ? "active" : ""}>
            <input checked={viewMode === "threeD"} name="sea-view" onChange={() => setViewMode("threeD")} type="radio" />
            <Box aria-hidden="true" size={18} />
            3D model
          </label>
        </fieldset>

        <SeaSlider label="wave curvature" max={1} min={0} onChange={setWaveEnergy} step={0.02} value={waveEnergy} />
        <SeaSlider label="cloud parabolas" max={1} min={0} onChange={setCloudCover} step={0.02} value={cloudCover} />
        <SeaSlider label="wind drift" max={1} min={0} onChange={setWind} step={0.02} value={wind} />
        <SeaSlider label="tide line" max={1} min={0} onChange={setTide} step={0.02} value={tide} />
        <SeaSlider label="sun path" max={1} min={0} onChange={setSun} step={0.02} value={sun} />
        <SeaSlider label="event threshold" max={1} min={0} onChange={setEventThreshold} step={0.02} value={eventThreshold} />
        <SeaSlider label="motion speed" max={1.5} min={0.1} onChange={setMotionSpeed} step={0.05} value={motionSpeed} />

        <button
          className="sea-motion-toggle"
          onClick={() => setMotionEnabled((current) => !current)}
          type="button"
        >
          {motionEnabled ? <Pause aria-hidden="true" size={18} /> : <Play aria-hidden="true" size={18} />}
          {motionEnabled ? "Pause motion" : "Play motion"}
        </button>

        <div className="sea-palettes" aria-label="Color palette">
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

        <div className="sea-actions">
          <button onClick={() => setSeed((current) => current + 137)} type="button">
            <Shuffle aria-hidden="true" size={18} />
            New coast
          </button>
          <button onClick={reset} type="button">
            <RotateCcw aria-hidden="true" size={18} />
            Reset
          </button>
        </div>

        <div className="sea-export-actions" aria-label="Export seascape">
          <button onClick={exportCurrentViewPng} type="button">
            <Download aria-hidden="true" size={18} />
            Export PNG
          </button>
          <button onClick={exportPolypadJson} type="button">
            <Download aria-hidden="true" size={18} />
            Polypad JSON
          </button>
        </div>
        {exportMessage ? (
          <p className="sea-export-status" aria-live="polite">
            {exportMessage}
          </p>
        ) : null}

        <nav className="sea-links" aria-label="Other pages">
          <Link href="/import-pack">Import pack</Link>
          <Link href="/amplify">Amplify</Link>
          <Link href="/fractal">Fractal</Link>
          <Link href="/art">Quadratic art</Link>
        </nav>
      </aside>

      <section className="sea-gallery" aria-labelledby="sea-title">
        <header className="sea-header">
          <div>
            <p className="eyebrow">quadratic seascape polypad</p>
            <h1 id="sea-title">Build a Coast From Parabolas</h1>
          </div>
          <div className="sea-meta">
            <GalleryHorizontalEnd aria-hidden="true" size={21} />
            <span>Move a slider and redraw the coast, data, probability, and geometry.</span>
          </div>
        </header>

        <section
          aria-label={viewMode === "twoD" ? "Generated two dimensional coastal scene" : "Generated three dimensional coastal model"}
          className={viewMode === "threeD" ? "sea-stage sea-stage-3d" : "sea-stage"}
        >
          {viewMode === "twoD" ? (
            <>
              <canvas ref={canvasRef} />
              <svg
                className="sea-overlay"
                onPointerCancel={stopDrag}
                onPointerLeave={stopDrag}
                onPointerMove={updateFromPointer}
                onPointerUp={stopDrag}
                ref={overlayRef}
                role="img"
                viewBox={`0 0 ${metrics.width} ${metrics.height}`}
              >
                <title>Draggable quadratic controls for the generated coast</title>
                <path className="sea-guide-wave" d={wavePath} />
                <path className="sea-guide-shore" d={shorePath} />
                <path
                  className="sea-guide-cloud"
                  d={`M ${150 - 90 * cloudGuideScale} ${150} Q ${150 - 45 * cloudGuideScale} ${
                    78 - 22 * cloudCover
                  } ${150} ${136} Q ${150 + 45 * cloudGuideScale} ${78 - 22 * cloudCover} ${
                    150 + 90 * cloudGuideScale
                  } ${150}`}
                />
                <g className="sea-sample-layer" aria-hidden="true">
                  {waveSamples.map((sample) => (
                    <g className={`sea-sample-buoy ${sample.band}${sample.height >= eventThreshold ? " event" : ""}`} key={sample.id}>
                      <line x1={sample.screenX} x2={sample.screenX} y1={sample.screenY + 12} y2={sample.screenY + 34} />
                      <circle cx={sample.screenX} cy={sample.screenY} r={5 + sample.height * 7} />
                      {sample.id % 4 === 0 ? (
                        <text x={sample.screenX} y={sample.screenY - 16}>
                          {(sample.height * 10).toFixed(0)}
                        </text>
                      ) : null}
                    </g>
                  ))}
                </g>
                <g className={dragging === "sun" ? "sea-handle active" : "sea-handle"} onPointerDown={(event) => beginDrag("sun", event)}>
                  <circle cx={metrics.sunX} cy={metrics.sunY} r="15" />
                  <text x={metrics.sunX} y={metrics.sunY - 24}>sun vertex</text>
                </g>
                <g className={dragging === "wave" ? "sea-handle active" : "sea-handle"} onPointerDown={(event) => beginDrag("wave", event)}>
                  <circle cx={metrics.width * 0.5} cy={metrics.waveControlY} r="15" />
                  <text x={metrics.width * 0.5} y={metrics.waveControlY - 24}>wave control</text>
                </g>
                <g className={dragging === "shore" ? "sea-handle active" : "sea-handle"} onPointerDown={(event) => beginDrag("shore", event)}>
                  <circle cx={metrics.width * 0.72} cy={metrics.shore - lerp(10, 34, waveEnergy) * 0.55} r="15" />
                  <text x={metrics.width * 0.72} y={metrics.shore - lerp(10, 34, waveEnergy) * 0.55 - 24}>shore vertex</text>
                </g>
                <g className={dragging === "cloud" ? "sea-handle active" : "sea-handle"} onPointerDown={(event) => beginDrag("cloud", event)}>
                  <circle cx="150" cy={78 - 22 * cloudCover} r="15" />
                  <text x="150" y={52 - 22 * cloudCover}>cloud dome</text>
                </g>
              </svg>
              <div className="sea-readout">
                <span>2D view | seed {seed}</span>
                <strong>{palette} coast</strong>
                <small>
                  {motionEnabled ? "animated" : "frozen"} parabolas | {dataSummary.eventCount}/{dataSummary.sampleCount} buoys above
                  threshold
                </small>
              </div>
            </>
          ) : (
            <>
              <ThreeCoastModel
                className="sea-three-scene sea-main-three-scene"
                geometry={geometrySummary}
                motionEnabled={motionEnabled}
                motionSpeed={motionSpeed}
                tide={tide}
                waveEnergy={waveEnergy}
                wind={wind}
              />
              <div className="sea-readout">
                <span>3D view</span>
                <strong>solid coastal model</strong>
                <small>triangular prism sail | cylinder buoy | rectangular prism dock | waved ocean surface</small>
              </div>
            </>
          )}
        </section>

        <section className="sea-equation-strip" aria-label="Live quadratic equations">
          <div>
            <span>wave crest</span>
            <strong>y = {waveCoefficient.toFixed(2)}(x - h)^2 + k</strong>
          </div>
          <div>
            <span>cloud dome</span>
            <strong>y = -{(0.2 + cloudCover * 0.55).toFixed(2)}(x - h)^2 + k</strong>
          </div>
          <div>
            <span>shoreline</span>
            <strong>y = {shoreCoefficient.toFixed(2)}(x - h)^2 + k</strong>
          </div>
        </section>

        <ProbabilityDataLab samples={waveSamples} summary={dataSummary} threshold={eventThreshold} />

        <GeometryHarborLab
          geometry={geometrySummary}
          motionEnabled={motionEnabled}
          motionSpeed={motionSpeed}
          tide={tide}
          waveEnergy={waveEnergy}
          wind={wind}
        />

        <section className="sea-info-grid">
          <article className="sea-panel">
            <Cloud aria-hidden="true" size={24} />
            <span>cloud system</span>
            <strong>Clouds are stitched from drifting downward-opening quadratic Bézier domes.</strong>
            <p>The cloud slider changes how many parabolic domes appear, while motion lets the sky breathe.</p>
          </article>
          <article className="sea-panel">
            <Waves aria-hidden="true" size={24} />
            <span>wave field</span>
            <strong>Waves are animated stacks of quadratic arcs, each with its own vertex and width.</strong>
            <p>Higher curvature pulls the control point upward, making sharper crests, moving foam, and a livelier shore.</p>
          </article>
          <article className="sea-panel dark">
            <Sun aria-hidden="true" size={24} />
            <span>art prompt</span>
            <strong>Freeze the motion, drag a handle, then play it again.</strong>
            <p>Explain how changing a vertex or control point changes the feeling of the coast.</p>
          </article>
          <article className="sea-panel wide">
            <Wind aria-hidden="true" size={24} />
            <span>classroom connection</span>
            <strong>Students manipulate quadratic curvature, vertices, and translations to create a coastal artwork.</strong>
            <div className="sea-rule-stack">
              <code>wave: y = a(x - h)^2 + k</code>
              <code>cloud dome: quadraticCurveTo(control, end)</code>
              <code>shoreline: two joined quadratic arcs</code>
            </div>
          </article>
        </section>
      </section>
    </main>
  );
}
