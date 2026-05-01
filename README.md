# Quadratic Polypad

An interactive Next.js application for visually solving quadratic equations.

This repository is configured as a private local project with `"private": true` in `package.json`. It is meant for local builds, installs, and private source control, not npm publishing.

The app connects three views of the same equation:

- Coefficient controls for `a`, `b`, and `c`
- A draggable graph of `y = ax^2 + bx + c`
- A completing-the-square tile model for the normalized equation

## Quick Start

```bash
npm install
npm run dev
```

Open `http://localhost:3000`.

For local-only workspace builds where dependencies already exist in an enclosing workspace, the scripts set `NEXT_IGNORE_INCORRECT_LOCKFILE=1` so Next.js does not try to patch a parent lockfile.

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
