# Quadratic Polypad

An interactive Next.js application for visually solving quadratic equations.

The source is ready for GitHub and Vercel deployment.

The app connects three views of the same equation:

- Coefficient controls for `a`, `b`, and `c`
- A draggable graph of `y = ax^2 + bx + c`
- A completing-the-square tile model for the normalized equation

## Quick Start

Use Node.js `20.19.0` or newer. If you use `nvm`, run:

```bash
nvm use
```

Then install dependencies and start the local dev server:

```bash
npm install
npm run dev
```

Open `http://localhost:3000`.

The default page is now a guided visual activity based on the 10-screen quadratic
flow. The original open-ended polypad studio is still available at
`http://localhost:3000/studio`.

A more expressive gallery-style quadratic visualization is available at
`http://localhost:3000/art`.

A nature-fractal art page based on the Barnsley fern is available at
`http://localhost:3000/fractal`.

An Amplify-style submission page with a geometric virtual manipulative is
available at `http://localhost:3000/amplify`.

A quadratic cloud, beach, and wave polypad generator is available at
`http://localhost:3000/seascape`.

A classroom handoff page for building the seascape inside Amplify Polypad is
available at `http://localhost:3000/import-pack`. It exports a 2D background
PNG, 3D reference PNG, native Polypad recipe JSON, and a teacher checklist for
rebuilding and importing the saved Polypad URL into Activity Builder.

If port `3000` is busy, choose another port:

```bash
npm run dev -- -p 3001
```

## Vercel Deployment

This project is ready for Vercel as a standard Next.js app.

- Framework preset: `Next.js`
- Install command: `npm ci`
- Build command: `npm run build`
- Output directory: Vercel auto-detects the Next.js `.next` output
- Node.js: pinned to `20.x` through `package.json` `engines`

The included `vercel.json`, `.npmrc`, `package-lock.json`, and `package.json`
are set up so Vercel installs from the public npm registry and builds without
workspace-specific local assumptions.

## Scripts

```bash
npm run dev        # start the Next.js dev server
npm run build      # create a production build
npm run start      # serve the production build
npm run lint       # run ESLint
npm run typecheck  # run TypeScript checks
```

## How It Solves Quadratics

The app starts with:

```text
ax^2 + bx + c = 0
```

It computes the discriminant:

```text
D = b^2 - 4ac
```

Then it shows the roots on the graph when they are real. Dragging a root marker rebuilds the equation as:

```text
y = a(x - r1)(x - r2)
```

The completing-the-square panel divides by `a`:

```text
x^2 + px + q = 0
p = b / a
q = c / a
```

Then it completes the square:

```text
x^2 + px = -q
(x + p / 2)^2 = (p / 2)^2 - q
x = -p / 2 +/- sqrt((p / 2)^2 - q)
```

If the completed square area is negative, the graph shows no real x-intercepts and the roots are complex.

## Project Structure

```text
app/
  globals.css        global visual system
  layout.tsx         app metadata and shell
  page.tsx           home route
components/
  QuadraticPolypad.tsx
docs/
  HOW_TO_BUILD.md    detailed implementation guide
```

## Design Notes

This is built as a direct tool, not a landing page. The first screen is the usable math studio. The interface keeps the algebra, graph, and tile model synchronized so learners can see the same quadratic from multiple angles.
