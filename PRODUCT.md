# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

- **Students, grades 5–6 (primary):** play in class on school tablets, PCs, or at the classroom interactive board. They enter a 6-character class code, get an automatic anonymous alias, and solve the same puzzle on their own board. Many will not read instructions, and controls must work with a mouse, a single finger, and a teacher pointing at a large board.
- **Teachers:** log in with an email magic link, create classes, issue and close join codes, distribute one mission to the whole class, watch recent presence, and read or export results (success rate, solve time, attempt count). Their job is running a lesson, not playing.

## Product Purpose

A 3D spatial-reasoning game tied to the Korean elementary 쌓기나무 (unit-cube stacking) unit. Two gates with holes approach from the **back** and the **left**; the student must build a cube structure whose back and left projections match both holes exactly before time runs out. Success means the student reasons from two 2D views to a 3D structure; partial fits fail, and any structure with the right projections passes.

## Positioning

Judging is exact projection matching on an integer grid, not a picture or a cube count, so many different structures are correct and the failure feedback can name exactly which cells stick out and which holes are still empty, per direction. The approaching gates turn a textbook exercise into a timed, physical-feeling challenge.

## Operating Context

- Classroom lesson: the teacher projects the class code, students join, the teacher starts one mission for all, and students retry after failure.
- Devices: PC (mouse), tablets (touch, where placing cubes and moving the camera must not conflict), and classroom interactive boards (large type, large targets).
- Local demo mode works with no external services and saves nothing; class mode needs Supabase and server functions configured.

## Capabilities and Constraints

- MVP uses 1×1×1 unit cubes only, stacked as contiguous columns (no floating cubes); boards are 2×2×2 (tutorial) or 3×3×3 (easy, medium).
- Fixed world axes: x right, y up, z forward; "back" and "left" never change with the camera.
- Game phases: ready → playing → judging → animating → result. One submission per attempt; no edits after submitting.
- Class-mode times and results are validated on the server; the client's success claim is never stored.
- Korean UI by default.
- Out of scope for now: polycube pieces, a third (top) gate, minimum-cube missions, student-made puzzles, live class competitions.

## Brand Commitments

- Name: **Cube Escape – 쌓기나무 탈출**.
- Visual direction pinned by the owner: "Playful Geometric Toy": real toys and math manipulatives moved into digital space. Child-friendly but not childish. Craft-bar references (set the quality bar, not the look): Captain Toad, Big Brain Academy, Monument Valley, LEGO Builder's Journey.
- Student screens should feel like a commercial puzzle game; teacher screens like a tidy, professional education service.
- Banned by the owner: purple gradients, glassmorphism, heavy shadows, neon, repeated identical rounded cards, emoji UI icons, unnecessary badges, decorative English copy.
- Graphics and puzzles are original; no copied images, logos, or problem sets from commercial manipulatives.

## Evidence on Hand

- No real classroom data, testimonials, or deployment yet. Do not invent usage numbers, schools, or claims.
- Final service name and public license still need to be confirmed before launch.

## Product Principles

1. The 3D board is the protagonist; every panel has to earn its place.
2. Failure is information, not punishment: show which direction failed and why, then make retrying the obvious next move.
3. State is never color alone: shapes, symbols, and words always back it up.
4. One core action per screen, with targets at least 48px.
5. Collect nothing about students beyond an anonymous alias and their results.

## Accessibility & Inclusion

- Touch targets ≥ 48px; no hover-only controls; keyboard alternative for placing cubes (floor-cell buttons).
- Color-blind-safe direction coding (blue vs. yellow, plus labels and shapes); ✕ / ○ symbols for extra and missing cells.
- Readable at classroom-board distance.
