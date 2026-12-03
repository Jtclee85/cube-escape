---
version: 1
slug: "src-game-gamescreen-tsx"
primary_target: "src/game/GameScreen.tsx"
related_targets: ["src/ui/Home.tsx","src/demo/DemoPage.tsx","src/student/StudentApp.tsx","src/three/Scene.tsx"]
---

Scope: student surfaces (game screen, home, join/alias/lobby, demo level select). Mode: Experience (game screen), Persuade-light for home: the one action is entering a class code.
Audience: grades 5–6 in class, on tablet, PC, or interactive board. Job: build a structure that fits two gate holes; retry after failure.
Constraints: preserve all game logic, test ids, Korean copy meaning; 48px+ targets; state never color-only.

## Direction contract
THESIS: The screen is a toy tray on a table, not a web app with a 3D widget. The category default (side panel + toolbar + canvas in a box) is refused: the canvas is full-bleed and the HUD sits on it as a few physical toy parts.
OWN-WORLD: Maple-wood unit cubes with bevelled edges on a deep pegboard-teal tray, under a clear mint-sky field. Gates are painted toy plates: back = cobalt #2D5BD7, left = marigold #F2B705, holes punched through. Toy-key buttons: solid colour, darker bottom lip that compresses on press. Display face Do Hyeon, UI face Pretendard. Lucide line icons, 2.25 stroke. Errors in tomato #E5483A with ✕; missing in ring ○.
STORY: The student sees two punched cards (the gate holes), builds on the tray, watches the plates slide in, presses 완성, and either the plates pass through or the failing plate stops red with ✕/○ marks; one tap retries.
FIRST VIEWPORT: Full-bleed tray scene. Top-left: two punched target cards stacked (blue back, yellow left), current projection shown as wood tiles inside the holes when hints are on. Top-centre: timer numerals with a shrinking gate track. Top-right: cube count + exit. Right edge: camera cluster (views, rotate, zoom). Bottom-centre: tool tray (쌓기/빼기/돌리기 switch, undo/redo/reset). Bottom-right: the one big tomato 완성 key.
FORM: pinned whole by the owner's brief; seed: none (pinned) — "Playful Geometric Toy 스타일", "3D 게임 공간이 화면의 주인공", "실제 장난감을 조작하는 듯한 물리적 버튼". Signature interaction: cubes drop onto the tray with a springy settle; plates slam to a stop on failure.
FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance
