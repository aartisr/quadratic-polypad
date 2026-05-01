# How To Build The Quadratic Polypad

This document explains how the app is assembled and how to extend it.

## 1. Create The Next.js App

Create a project with the App Router, TypeScript, and ESLint:

```bash
npx create-next-app@latest quadratic-polypad --ts --eslint --app
cd quadratic-polypad
npm install lucide-react
```

Keep the package private for local builds and private repository usage:

```json
{
  "private": true
}
```

For this repo, the scripts include `NEXT_IGNORE_INCORRECT_LOCKFILE=1`. That keeps local builds quiet when the app is nested inside a larger workspace and Next.js can see a parent lockfile.

The implementation here keeps the app intentionally small:

```text
app/layout.tsx
app/page.tsx
app/globals.css
components/QuadraticPolypad.tsx
```

## 2. Model The Equation

Represent the quadratic with three coefficients:

```ts
type Coefficients = {
  a: number;
  b: number;
  c: number;
};
```

The equation is:

```text
ax^2 + bx + c = 0
```

The solver computes:

```text
D = b^2 - 4ac
```

Use the discriminant to classify the result:

- `D > 0`: two real roots
- `D = 0`: one double root
- `D < 0`: complex roots
- `a = 0`: linear fallback

The graph evaluates the function with:

```ts
function evaluate({ a, b, c }: Coefficients, x: number) {
  return a * x * x + b * x + c;
}
```

## 3. Build The Graph

The graph is an SVG because it gives precise control over axes, labels, markers, and pointer interaction.

The graph builder:

1. Samples the curve across the visible x-window.
2. Computes a y-window that includes the x-axis.
3. Converts math coordinates into SVG coordinates.
4. Builds an SVG path for the parabola.

The two coordinate transforms are:

```ts
const xToSvg = (x: number) =>
  ((x - xMin) / (xMax - xMin)) * SVG_WIDTH;

const yToSvg = (y: number) =>
  SVG_HEIGHT - ((y - yMin) / (yMax - yMin)) * SVG_HEIGHT;
```

The y-transform is inverted because SVG y-values increase downward.

## 4. Add Draggable Roots

When the equation has real roots, render each root as a marker on the x-axis.

When a marker is dragged, keep `a` fixed and rebuild the quadratic from its roots:

```text
y = a(x - r1)(x - r2)
```

Expanding gives:

```text
b = -a(r1 + r2)
c = a r1 r2
```

That makes root dragging feel like a visual equation editor: moving an intercept immediately changes the symbolic equation, the graph, and the algebra tile model.

## 5. Complete The Square

To show the geometric solution, normalize the quadratic:

```text
x^2 + px + q = 0
p = b / a
q = c / a
```

Then move the constant:

```text
x^2 + px = -q
```

Split the middle term into two equal side strips:

```text
p / 2
```

Add the missing corner:

```text
(p / 2)^2
```

The completed square becomes:

```text
(x + p / 2)^2 = (p / 2)^2 - q
```

The root center is:

```text
-p / 2
```

The root spread is:

```text
sqrt((p / 2)^2 - q)
```

So the roots are:

```text
x = -p / 2 +/- sqrt((p / 2)^2 - q)
```

This is exactly the quadratic formula after substituting `p = b / a` and `q = c / a`.

## 6. Connect Every View To One State

The key design choice is one shared state object:

```ts
const [coefficients, setCoefficients] = useState<Coefficients>({
  a: 1,
  b: -3,
  c: 2,
});
```

Every visual layer reads from that same state:

- Sliders and numeric inputs update `coefficients`
- The graph samples `coefficients`
- Root markers update `coefficients`
- The square panel normalizes `coefficients`
- The metric panel computes roots from `coefficients`

That keeps the app coherent. There is no separate graph state, algebra state, or solution state to reconcile.

## 7. Style The Studio

The CSS uses a restrained, work-focused interface:

- Three responsive panes: controls, graph, algebra
- High contrast math labels
- Fixed graph aspect ratio
- Stable button and input dimensions
- Color-coded coefficient and tile regions

For mobile, the grid collapses into one column so controls, graph, and square model remain legible.

## 8. Verify The App

Run:

```bash
npm run lint
npm run typecheck
npm run build
```

Manual checks:

- Drag a root handle and confirm the equation changes.
- Switch to the `Complex` preset and confirm there are no real x-intercepts.
- Switch to the `Tangent` preset and confirm the double root sits on the vertex.
- Change `a` from positive to negative and confirm the parabola flips.
- Shrink the browser below mobile width and confirm panels do not overlap.

## Extension Ideas

- Add exportable worksheets for the current equation.
- Add a history rail that records every equation state.
- Add a factorization panel for integer roots.
- Add a teacher mode with locked presets.
- Add challenge cards where learners match a graph to a polynomial.
