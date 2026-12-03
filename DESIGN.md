---
name: Cube Escape – 쌓기나무 탈출
description: A maple-cube toy tray under a mint sky; two painted gate plates with punched holes test a child's spatial reasoning.
colors:
  sky: "#cdebe3"
  tray: "#1e6b63"
  tray-deep: "#154d47"
  tray-cell: "#2a8277"
  wood: "#e7b877"
  wood-dark: "#b9844a"
  wood-ink: "#6b4521"
  back: "#2d5bd7"
  back-lip: "#1e3f9e"
  back-tint: "#e3eafb"
  left: "#f2b705"
  left-lip: "#b88900"
  left-ink: "#3b2a00"
  left-tint: "#fdf3cf"
  tomato: "#e5483a"
  tomato-lip: "#b23226"
  tomato-tint: "#fde4e1"
  ok: "#24864a"
  ok-lip: "#17643a"
  ink: "#17302c"
  ink-soft: "#46605a"
  paper: "#fbfcfa"
  work: "#f2f6f4"
  line: "#cfdcd8"
  line-strong: "#9fb6b0"
typography:
  display:
    fontFamily: "'Do Hyeon', 'Pretendard Variable', sans-serif"
    fontSize: "clamp(3.4rem, 8vw, 5.8rem)"
    fontWeight: 400
    lineHeight: 1.15
  headline:
    fontFamily: "'Do Hyeon', 'Pretendard Variable', sans-serif"
    fontSize: "clamp(2.2rem, 5vw, 3rem)"
    fontWeight: 400
    lineHeight: 1.15
  title:
    fontFamily: "'Do Hyeon', 'Pretendard Variable', sans-serif"
    fontSize: "1.45rem"
    fontWeight: 400
    lineHeight: 1.15
  numeral:
    fontFamily: "'Do Hyeon', 'Pretendard Variable', sans-serif"
    fontSize: "2.2rem"
    fontWeight: 400
    lineHeight: 1
    fontFeature: "tnum"
  body:
    fontFamily: "'Pretendard Variable', 'Apple SD Gothic Neo', 'Malgun Gothic', system-ui, sans-serif"
    fontSize: "18px"
    fontWeight: 400
    lineHeight: 1.5
  label:
    fontFamily: "'Pretendard Variable', 'Apple SD Gothic Neo', 'Malgun Gothic', system-ui, sans-serif"
    fontSize: "0.86rem"
    fontWeight: 650
    lineHeight: 1.3
rounded:
  cell: "5px"
  chip: "8px"
  small: "10px"
  sheet: "12px"
  part: "14px"
  key-large: "20px"
  plate: "24px"
spacing:
  hud-edge: "14px"
  hud-gap: "10px"
  part-pad: "8px"
  stack: "0.6rem"
  section: "1.2rem"
components:
  button-key:
    backgroundColor: "{colors.paper}"
    textColor: "{colors.ink}"
    rounded: "{rounded.small}"
    padding: "0.45em 1em"
    height: "48px"
  button-primary:
    backgroundColor: "{colors.tray}"
    textColor: "{colors.paper}"
    rounded: "{rounded.small}"
    padding: "0.45em 1em"
    height: "48px"
  button-go:
    backgroundColor: "{colors.tomato}"
    textColor: "{colors.paper}"
    rounded: "{rounded.small}"
    padding: "0.45em 1em"
    height: "48px"
  button-danger:
    backgroundColor: "{colors.paper}"
    textColor: "{colors.tomato-lip}"
    rounded: "{rounded.small}"
    height: "48px"
  button-submit:
    backgroundColor: "{colors.tomato}"
    textColor: "{colors.paper}"
    typography: "{typography.numeral}"
    rounded: "{rounded.key-large}"
    width: "210px"
    height: "84px"
  switch:
    backgroundColor: "{colors.tray-deep}"
    textColor: "{colors.paper}"
    rounded: "{rounded.part}"
    padding: "5px"
  switch-option-on:
    backgroundColor: "{colors.paper}"
    textColor: "{colors.ink}"
    rounded: "{rounded.small}"
    height: "48px"
  hud-part:
    backgroundColor: "{colors.paper}"
    textColor: "{colors.ink}"
    rounded: "{rounded.part}"
  target-card-back:
    backgroundColor: "{colors.back}"
    textColor: "{colors.paper}"
    rounded: "{rounded.part}"
    padding: "8px 10px 10px"
  target-card-left:
    backgroundColor: "{colors.left}"
    textColor: "{colors.left-ink}"
    rounded: "{rounded.part}"
    padding: "8px 10px 10px"
  plate:
    backgroundColor: "{colors.paper}"
    textColor: "{colors.ink}"
    rounded: "{rounded.plate}"
    width: "520px"
  result-sheet:
    backgroundColor: "{colors.paper}"
    textColor: "{colors.ink}"
    rounded: "{rounded.plate}"
    padding: "1.1rem 1.4rem 1.3rem"
    width: "720px"
  input-code:
    backgroundColor: "#ffffff"
    textColor: "{colors.ink}"
    typography: "{typography.headline}"
    rounded: "{rounded.part}"
    height: "76px"
  console-sheet:
    backgroundColor: "#ffffff"
    textColor: "{colors.ink}"
    rounded: "{rounded.sheet}"
    padding: "1.1rem 1.2rem"
  code-cube:
    backgroundColor: "{colors.wood}"
    textColor: "{colors.wood-ink}"
    rounded: "9px"
    size: "clamp(42px, 5.2vw, 62px)"
---

# Design System: Cube Escape – 쌓기나무 탈출

## Overview

**Creative North Star: "The Toy Tray on the Table"**

Every student screen is a physical toy set seen from above a classroom desk: bevelled maple unit cubes stacked on a deep pegboard-teal tray, under a clear mint-sky field, with two painted toy plates (cobalt for the back, marigold for the left) sliding in with holes punched through them. The 3D board is the protagonist and runs full-bleed; the interface is not a panel around a canvas but a handful of separate toy parts resting on the scene: punched target cards, a timer with a shrinking track, a camera cluster, a tool tray, and one big tomato key that says 완성. Buttons are toy keys with a darker bottom lip that compresses when pressed.

The teacher console is the same world at rest: an off-white work ground, a pegboard-teal header band, Do Hyeon only for headings, Pretendard for everything else, tabular numerals in tables. The world enters there only through palette, type and one signature move, the join code rendered as six maple cube faces readable from the back of a classroom. Child-friendly, never childish; tidy, never SaaS.

Confirmed rejections (owner): purple gradients, glassmorphism, heavy shadows, neon, repeated identical rounded cards, emoji UI icons, unnecessary badges, decorative English copy.

**Key Characteristics:**
- Full-bleed 3D tray scene; HUD as discrete physical parts, never a sidebar or toolbar frame.
- Toy-key buttons: solid colour, darker bottom lip (5px) that compresses to 2px on press.
- Direction is coded three ways at once: colour (cobalt back / marigold left), a drawn direction glyph, and the Korean word (뒤 / 왼쪽).
- Failure is information: tomato ✕ (lucide X) for cells that stick out, ring ○ (lucide Circle) for holes not filled, hatching for collisions.
- Maple wood is the material of the student's own work everywhere: 3D cubes, "my shape" cells, waiting dots, code cubes, illustrations.

## Colors

A sunlit toy palette: one mint field, one teal tray, natural maple, two primary-paint direction colours, and tomato reserved for failure and the one go action.

### Primary
- **Pegboard Teal** (tray): the tray body, primary buttons, the teacher header band, links, progress fills, focus-adjacent accents. The system's structural colour.
- **Deep Pegboard** (tray-deep): bottom lips of teal keys, the segmented switch body, headings on sky and work grounds.
- **Tray Cell Teal** (tray-cell): checker cells on the 3D tray (alternating with #2f8b7f) and the keyboard column-pad keys.

### Secondary
- **Cobalt Back Plate** (back), **Cobalt Lip** (back-lip), **Cobalt Wash** (back-tint): everything that means "뒤 / back": the back gate, back target card, back direction chip, the student alias name, rule icons.
- **Marigold Left Plate** (left), **Marigold Lip** (left-lip), **Marigold Ink** (left-ink), **Marigold Wash** (left-tint): everything that means "왼쪽 / left". Text on marigold is always Marigold Ink, never white. Marigold is also the text-selection colour and the outer focus ring.

### Tertiary
- **Tomato** (tomato), **Tomato Lip** (tomato-lip), **Tomato Wash** (tomato-tint): failure (failed gate plate, culprit cubes, ✕/○ cells, urgent timer) and the single go action per screen (완성, 입장, 시작, 다시 도전). Tomato Lip carries tomato-coloured text on light grounds.
- **Leaf Green** (ok) and **Leaf Lip** (ok-lip): success seal, success heading, "recent" presence pip, good result rows.

### Neutral
- **Mint Sky** (sky): the student field behind the scene and every student page; also the colour of a target hole in a punched card.
- **Maple** (wood), **Maple Shade** (wood-dark), **Maple Ink** (wood-ink): unit cubes, "my shape" cells, the cube-count icon, code cubes, waiting dots.
- **Pine Ink** (ink) body text; **Pine Ink Soft** (ink-soft) secondary text and table heads.
- **Toy Paper** (paper) HUD parts, plates and keys; **Work Ground** (work) teacher background and inset rows; pure white for teacher sheets and inputs.
- **Seam** (line) hairlines and key borders; **Seam Strong** (line-strong) key lips, table head rules, input borders, scrollbar thumb.

### Named Rules
**The Two Plates Rule.** Cobalt means back and marigold means left, everywhere, with no other use. Neither colour ever appears without its glyph and its word.

**The Tomato Budget Rule.** Tomato is spent on failure and on the one go key of a screen. A screen with two filled tomato keys is wrong; secondary actions are paper keys.

**The Maple Is Yours Rule.** Wood tone marks the student's own structure and cubes. Never use maple for chrome, badges or decoration that is not a cube.

## Typography

**Display Font:** Do Hyeon (self-hosted via @fontsource/do-hyeon), falling back to Pretendard Variable
**Body Font:** Pretendard Variable (self-hosted via the pretendard package, dynamic subset), falling back to Apple SD Gothic Neo, Malgun Gothic, system-ui

**Character:** Do Hyeon is a chunky, stencil-cut Korean display face that reads like letters printed on a toy box; Pretendard is a calm, precise UI sans that keeps the teacher console professional. Do Hyeon is always weight 400 (it has one weight; never synthesize bold: `font-synthesis: none`).

### Hierarchy
- **Display** (400, clamp(3.4rem, 8vw, 5.8rem), 1.15): the home wordmark headline only.
- **Headline** (400, clamp(2.2rem, 5vw, 3rem); result heading clamp(1.9rem, 4vw, 2.6rem); plate heading 2.3rem): student stage cards, plates, result sheet, practice page title.
- **Title** (400, 1.15 to 1.45rem): teacher section heads, punched-card captions, direction chips, gate labels in the scene.
- **Numeral** (Do Hyeon 400, 2.2rem timer / 1.9rem cube count, line-height 1, tabular): game numbers, the 완성 key (2rem), code input (2.2rem, 0.3em tracking, uppercase).
- **Body** (Pretendard 400 to 560, 18px root, 1.5): all reading text; lede 1.2rem at 28ch max. The root rises to 21px at 1600px+ for classroom boards.
- **Label** (Pretendard 650, 0.8 to 0.9rem): HUD sub-labels, legend, camera key captions, form labels; table heads 0.84rem/700 in ink-soft.

### Named Rules
**The Keep-All Rule.** Korean text never breaks inside a word: `word-break: keep-all` with `overflow-wrap: break-word` on the body; headings use `text-wrap: balance`, paragraphs `text-wrap: pretty`.

**The Counting Numerals Rule.** Every number that changes or is compared (timer, cube count, table columns) uses tabular numerals.

## Layout

**Game (student play):** the canvas fills the viewport (`100dvh`, no scroll). HUD parts sit in fixed zones 14px from the edges: top-left column (title chip, back card, left card, legend, hint toggle, column pad; max-height viewport minus 130px, scrolls internally), top-centre timer, top-right cube count and exit, right-edge camera cluster (vertically centred), bottom row with the tool tray centred and the 완성 key at bottom-right. From 900px wide the 3D camera view offset shifts the board right by min(140px, 9% of width) so it sits in the empty stage beside the card column. In the result phase the tool tray, timer and mode hint retire so the failed plate stays visible behind the result sheet.

**Student pages:** mint-sky field, content max 1080px, padding clamp(1rem, 3vw, 2.2rem). Home is a two-column grid (1.05fr / 1fr) of headline + code entry beside the isometric art; stage cards are centred at 640px max.

**Teacher console:** 64px teal header band; content max 1180px; class detail is a grid of minmax(300px, 0.85fr) / minmax(0, 1.6fr): join code and presence left, mission and results right.

**Rhythm:** HUD gaps 6 to 10px inside parts and between stacked parts; 0.6rem between keys in a row; 1.2rem between sheets.

**Breakpoints:**
- **≥1600px:** root font 21px; punched cards 176px wide.
- **≥1024px:** bottom HUD becomes a 1fr / auto / 1fr grid (tools centred, 완성 right-aligned).
- **≤900px:** home and console collapse to one column; the home art moves above the headline (max 380px).
- **≤760px (phones):** cards go side-by-side at 86px; title chip, legend and hint toggle hide; the timer moves top-right without its track; the camera cluster becomes a horizontal row above the tools (zoom keys hidden, pinch instead); the bottom becomes a grid: full-width mode switch, then undo/redo/reset beside a 60px 완성 key; the result sheet can grow to 86dvh and direction rows stack.
- **Short tablets (≤820px tall, ≥761px wide):** punched cards shrink to 106px with 8px gaps so the card column fits without scrolling.

## Elevation & Depth

Depth comes from the real 3D scene (a warm key light with soft shadow maps, a hemisphere fill of white over #9cc9bd) and, in the DOM, from physical thickness rather than floating: key lips, inset bevels and one soft lift shadow. There are no glows, no blur, no glass.

### Shadow Vocabulary
- **Part lift** (`box-shadow: 0 6px 16px rgba(23, 48, 44, 0.16)`): every HUD part, punched card, stage card and the 완성 key; the only resting shadow.
- **Plate lift** (`box-shadow: 0 14px 40px rgba(21, 77, 71, 0.28)`; result sheet at 0.3): ready/judging plates and the result sheet, the only layers that sit above the HUD.
- **Toy lip** (bottom border 5px in the lip colour; 8px on the 완성 and level keys): the thickness of a key. On press it compresses (2px; 3px on 완성) as the key moves down by the same amount.
- **Bevel inset** (`inset 0 -3px 0` to `inset 0 -6px 0` in the darker shade): maple cells, code cubes, waiting dots, result seal, active switch option.
- **Punched hole** (`inset 0 3px 0 rgba(0,0,0,0.22)`): a target hole in a card reads as cut through the plate.

### Named Rules
**The Thickness, Not Float Rule.** A control shows it can be pressed by having a lip, not by hovering in the air. The lip is the world's native depth device and is not a banned hard-offset shadow.

**The Two Lifts Rule.** Only part lift and plate lift exist. Anything heavier is the owner-banned heavy shadow.

## Shapes

Soft-cornered toy parts, never pills for containers: cells 5px, chips 8px, keys and small parts 10px, teacher sheets 12px, HUD parts and cards 14px, large keys and level tiles 20px, plates, stage cards and the result sheet 24px. The 3D cubes are RoundedBoxes (0.96 unit size, 0.07 radius), so a 0.04 gap shows between neighbours. Squares and grids carry meaning: punched cards are square grids of square cells; presence "away" is a rotated square pip, "recent" a round green pip, so the shape changes with the state. The only pill is the transient mode-hint label above the tool tray.

## Components

### Buttons (toy keys)
Tactile and confident: every key is a solid piece with a bottom lip.
- **Shape:** 10px corners, 2px border, 5px bottom lip; minimum 48×48px. Large keys (`big`) are 60px tall at 14px corners.
- **Default:** paper face, seam border, seam-strong lip, ink text, weight 650; icon 1.25em leading the word.
- **Primary:** teal face with deep-pegboard lip, white text. Hover lightens the face (#237a71).
- **Go:** tomato face with tomato-lip, white text. Hover #ee5546. One per screen.
- **Danger:** paper face, tomato-lip text, rose border (#f2b9b2 / lip #e39a91). Destructive actions are outlined, never filled.
- **Link:** no border or face, teal text, still 48px tall.
- **Press:** translateY(3px) while the lip shrinks to 2px, 90ms ease-out. Disabled is 40% opacity.
- **Focus:** 3px marigold outline, 2px offset, plus a 5px ink ring, on every focusable element.
- **완성 (submit) key:** Do Hyeon 2rem, 210×84px, 20px corners, 8px lip compressing to 3px with a 5px travel, carries the part lift.
- **Teacher console:** keys keep the lip but at 3px; header-band keys are transparent with a 40% white outline.

### Segmented switch (쌓기 / 빼기 / 돌리기)
A deep-pegboard trough (5px padding, 16px corners) holding transparent options in pale mint text (#d4ece6). The selected option (`aria-checked`) is a paper key with a 4px seam-strong inset lip and ink text. In the game tray it is 56px tall at 1.05rem.

### HUD parts
Paper, 14px corners, part lift, each a self-contained toy piece: the title chip (difficulty in Do Hyeon + small note), the timer (label, Do Hyeon numerals, a 150×14px track whose teal fill shrinks; both turn tomato when urgent; an infinity state for untimed play), the cube count (maple cube icon + Do Hyeon numeral), the camera cluster (64px-wide stacked keys with icon over caption: 기본, 뒤 in cobalt-lip, 왼쪽 in marigold-ink, 위; then rotate and zoom pairs), and the tool tray (switch + undo/redo/reset keys with icon over caption).

### Punched target cards (signature)
A card is the gate plate itself: cobalt (back) or marigold (left) face, 14px corners, caption in Do Hyeon with the direction glyph, then a square grid (132px wide by default) with 4px gaps.
- **Blocked cell:** a darker wash of the plate (rgba black 18% on cobalt, Marigold Ink 16% on marigold).
- **Target hole:** mint sky with a punched inset shadow.
- **Filled (my shape inside the hole):** maple with a maple-shade bevel.
- **Hit (my shape where the plate is solid):** 45° hatching of maple and tomato stripes, never a flat colour.
- **Extra (after judging):** tomato with a 3px white inset ring and a white lucide X (stroke 3).
- **Missing (after judging):** white with a 3px tomato inset ring and a tomato-lip lucide Circle (stroke 3).
- Every cell carries an aria-label naming floor, column and state. A legend part repeats swatches with words (구멍, 내 모양, 부딪힘 / 튀어나옴, 못 채움).

### Ready and judging plates
Centred paper plates (max 520px, 24px corners, plate lift) over a 30% deep-pegboard scrim, entering with a 320ms settle. The ready plate lists rules as 44px tinted icon tiles (cobalt wash, tomato wash, maple wash #f6e6cc) beside text, and ends in a full-width Do Hyeon go key (1.9rem, 76px, 7px lip). The judging plate is one Do Hyeon line with an icon.

### Result sheet
A paper sheet rising from the bottom centre (max 720px, 24px corners, 420ms settle) so the scene stays visible above it. Head: a 64px seal (leaf green with check, or tomato with X, both with a 6px inset lip) beside a Do Hyeon heading in leaf or tomato-lip. Then one row per direction on the work ground: a direction chip (cobalt or marigold, Do Hyeon, glyph + word, 104px min) followed by plain-language lines that start with inline lucide ✕/○ marks and name the count and the fix. A disclosure reveals cell-by-cell detail in words. Actions: 다시 도전 as the go key, then paper keys.

### Student stage cards
Paper, 24px corners, part lift, max 640px, used for join, alias and lobby steps. The alias is Do Hyeon in cobalt (clamp(2.4rem, 7vw, 3.6rem)). Waiting is shown by three 12px maple cubes hopping in turn (1.2s, 0.15s stagger), not a spinner. Facts are icon + word pairs with teal icons.

### Home code entry
Label in weight 700, then a 76px code input (Do Hyeon 2.2rem, 0.3em tracking, uppercase, 3px teal border, 14px corners, tomato caret) beside a 76px go key. Secondary paths are link keys below. The isometric art beside it is authored SVG: maple cubes on a teal tray with both punched plates.

### Practice level staircase
Three level keys in a row whose heights step up (270 / 310 / 350px) like stairs, each a paper key with 20px corners and an 8px lip, an isometric drawing of that level's structure, a Do Hyeon name and a short description. Single column on phones.

### Teacher console
- **Header band:** 64px teal, white wordmark in Do Hyeon 1.4rem, account text in pale mint.
- **Sheets:** white, 1px seam border, 12px corners, no shadow; a head row pairs a Do Hyeon title with its action.
- **Code cubes (signature):** each character of the join code on its own maple face (clamp(42px, 5.2vw, 62px), 9px corners, maple-shade bottom bevel 6px, highlight #f3d3a2 top 2px), Do Hyeon in Maple Ink.
- **Live mission:** 2px teal border on a pale teal ground (#eef7f5), a teal live tag with icon, compact punched cards, the end action as a danger key.
- **Presence:** pip + word (최근 접속 green circle / grey rotated square) so state is never colour alone.
- **Tables:** collapse, seam row rules, 2px seam-strong head rule, tabular numerals, numbers right-aligned; success rate as a number plus a 64×8px teal bar.
- **Class list rows:** name in 1.1rem bold, actions at the end, seam dividers.

### Icons
lucide-react line icons only, at the library's default stroke for actions and stroke 3 (3.5 on the in-scene culprit marker) for ✕/○ state marks; direction glyphs are authored SVG at stroke 2.4. Icons sit inside the key at 1.25em, 20 to 24px in parts.

### Motion
One authored moment per interaction, all physical:
- **Cube drop and settle:** a placed cube falls 0.7 units in 140ms, then squashes and rebounds with a damped oscillation for 200ms.
- **Pop-out:** a removed cube rises 0.6 units, shrinks to 30% and fades over 240ms.
- **Gates:** both plates approach in lockstep with the timer; on submit they travel to the judging plane over the first 35% of the animation. A failed plate turns tomato and rattles (decaying 60Hz shake of 0.06 units); a passed plate holds. On success both plates pass through the structure and fade out, and the structure hops twice.
- **DOM:** key press 90ms with `--ease-out`; plates enter 320ms and the result sheet 420ms with `--ease-settle`; toasts rise 220ms; culprit markers pop in 260ms.
- **Reduced motion:** drop, pop-out and hop are skipped in 3D; CSS animations and transitions drop to 1ms. Gate travel stays because it is the timer.

### 3D Scene
- Maple cubes are RoundedBoxes with a procedural grain texture and a deterministic per-position tone jitter, so a wall of cubes never looks tiled. Culprit cubes turn tomato and carry a floating ✕ marker; cubes about to be removed preview in pale tomato (#f3a79f).
- The tray is a deep teal slab with checker cells (#2a8277 / #2f8b7f) on a pale ground plane (#bfe2d8); floor edges carry Do Hyeon labels (앞, 오른쪽, and cobalt/marigold 뒤, 왼쪽 tags).
- Gate plates are 94% opaque painted slabs with darker lip edges and a Do Hyeon label above. When the camera moves behind a plate it drops to 38% so the structure stays visible.
- Camera: 40° field of view, preset views (기본, 뒤, 왼쪽, 위), rotate and zoom keys; touch separates placing (tap) from orbiting (돌리기 mode or two fingers).

## Do's and Don'ts

### Do:
- **Do** keep the 3D tray full-bleed and put controls on it as separate paper parts with the part lift (0 6px 16px rgba(23, 48, 44, 0.16)).
- **Do** give every pressable control a darker bottom lip that compresses on press (5px to 2px, 3px travel).
- **Do** pair cobalt with "뒤" and marigold with "왼쪽" plus the direction glyph, every time.
- **Do** mark state with a drawn shape and a word as well as colour: lucide X for extra, lucide Circle for missing, maple/tomato hatching for collisions.
- **Do** keep every target at least 48×48px, the 완성 key at 84px tall on tablets and desktops, and offer the keyboard column pad as an alternative to tapping the 3D board.
- **Do** set Korean copy with keep-all word breaking and tabular numerals for anything counted.
- **Do** spend tomato only on failure and on the single go key of a screen.
- **Do** theme browser surfaces from the palette: marigold selection, tomato caret, seam-strong scrollbars, marigold + ink focus ring.

### Don't:
- **Don't** use purple gradients, glassmorphism, neon, or heavy shadows beyond the two lifts.
- **Don't** build screens from repeated identical rounded cards; teacher sections are bordered sheets with different jobs, student steps are a single stage card.
- **Don't** use emoji or Unicode glyphs as icons; ✕ and ○ are drawn lucide icons.
- **Don't** add badges, eyebrows or decorative English labels; headings speak in Korean on their own.
- **Don't** put white text on marigold; use Marigold Ink.
- **Don't** use cobalt or marigold for anything that is not a direction, or maple for anything that is not the student's cubes.
- **Don't** wrap the board in a framed panel, sidebar or toolbar box.
