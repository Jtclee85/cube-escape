/**
 * 직접 그린 등각(isometric) 그림. 외부 이미지·로고를 쓰지 않는다.
 * 투영: 화면 X = (x − z)·cos30°, 화면 Y = (x + z)·sin30° − y. 기본 시점(앞·오른쪽 위)과 같은 방향이다.
 */
const C30 = Math.cos(Math.PI / 6)
const S30 = 0.5

const WOOD = { top: '#f3cf94', left: '#e7b877', right: '#c99257', line: '#9b6a37' }

type P = [number, number]
const pt = (x: number, y: number, z: number, s: number): P => [(x - z) * C30 * s, (x + z) * S30 * s - y * s]
const poly = (ps: P[]) => ps.map((p) => p.map((n) => n.toFixed(2)).join(',')).join(' ')

function cubeFaces(x: number, y: number, z: number, s: number, key: string) {
  const top = [pt(x, y + 1, z, s), pt(x + 1, y + 1, z, s), pt(x + 1, y + 1, z + 1, s), pt(x, y + 1, z + 1, s)]
  const left = [pt(x, y, z + 1, s), pt(x + 1, y, z + 1, s), pt(x + 1, y + 1, z + 1, s), pt(x, y + 1, z + 1, s)]
  const right = [pt(x + 1, y, z, s), pt(x + 1, y, z + 1, s), pt(x + 1, y + 1, z + 1, s), pt(x + 1, y + 1, z, s)]
  return (
    <g key={key} stroke={WOOD.line} strokeWidth={s * 0.03} strokeLinejoin="round">
      <polygon points={poly(left)} fill={WOOD.left} />
      <polygon points={poly(right)} fill={WOOD.right} />
      <polygon points={poly(top)} fill={WOOD.top} />
    </g>
  )
}

function sortedCubes(heights: number[][]) {
  const list: [number, number, number][] = []
  heights.forEach((row, z) => row.forEach((h, x) => Array.from({ length: h }, (_, y) => list.push([x, y, z]))))
  return list.sort((a, b) => a[0] + a[2] - (b[0] + b[2]) || a[1] - b[1])
}

function Tray({ w, d, s, pad = 0.35 }: { w: number; d: number; s: number; pad?: number }) {
  const t = 0.35
  const top = [pt(-pad, 0, -pad, s), pt(w + pad, 0, -pad, s), pt(w + pad, 0, d + pad, s), pt(-pad, 0, d + pad, s)]
  const front = [pt(-pad, 0, d + pad, s), pt(w + pad, 0, d + pad, s), pt(w + pad, -t, d + pad, s), pt(-pad, -t, d + pad, s)]
  const side = [pt(w + pad, 0, -pad, s), pt(w + pad, 0, d + pad, s), pt(w + pad, -t, d + pad, s), pt(w + pad, -t, -pad, s)]
  const cells = []
  for (let z = 0; z < d; z++)
    for (let x = 0; x < w; x++)
      cells.push(
        <polygon
          key={`${x}${z}`}
          points={poly([pt(x + 0.06, 0, z + 0.06, s), pt(x + 0.94, 0, z + 0.06, s), pt(x + 0.94, 0, z + 0.94, s), pt(x + 0.06, 0, z + 0.94, s)])}
          fill="#2a8277"
        />,
      )
  return (
    <g>
      <polygon points={poly(front)} fill="#154d47" />
      <polygon points={poly(side)} fill="#123f3a" />
      <polygon points={poly(top)} fill="#1e6b63" />
      {cells}
    </g>
  )
}

/** 게이트 판: dir=back 이면 z 평면, left 이면 x 평면. holes[y][col] (col = 월드 인덱스) */
function Plate({ dir, at, cols, h, holes, s, color, lip }: { dir: 'back' | 'left'; at: number; cols: number; h: number; holes: number[][]; s: number; color: string; lip: string }) {
  const m = 0.45
  const P = (u: number, y: number) => (dir === 'back' ? pt(u, y, at, s) : pt(at, y, u, s))
  const T = 0.28
  const PT = (u: number, y: number) => (dir === 'back' ? pt(u, y, at - T, s) : pt(at - T, y, u, s))
  const outline = [P(-m, 0), P(cols + m, 0), P(cols + m, h + m), P(-m, h + m)]
  const back = [PT(-m, 0), PT(cols + m, 0), PT(cols + m, h + m), PT(-m, h + m)]
  const holesEls = []
  for (let y = 0; y < h; y++)
    for (let c = 0; c < cols; c++)
      if (holes[y][c])
        holesEls.push(<polygon key={`${y}${c}`} points={poly([P(c + 0.04, y + 0.04), P(c + 0.96, y + 0.04), P(c + 0.96, y + 0.96), P(c + 0.04, y + 0.96)])} fill="#cdebe3" stroke={lip} strokeWidth={s * 0.035} />)
  return (
    <g>
      <polygon points={poly(back)} fill={lip} />
      <polygon points={poly(outline)} fill={color} />
      {holesEls}
    </g>
  )
}

/** 홈 화면 그림: 트레이 위 구조물과 다가오는 두 게이트 */
export function HomeArt({ className }: { className?: string }) {
  const s = 52
  const heights = [
    [0, 1, 3],
    [1, 2, 1],
    [2, 0, 0],
  ]
  // 위 구조물의 실제 투영 (뒤: [y][x], 왼쪽: [y][z])
  const back = [
    [1, 1, 1],
    [1, 1, 1],
    [0, 0, 1],
  ]
  const left = [
    [1, 1, 1],
    [1, 1, 1],
    [1, 0, 0],
  ]
  return (
    <svg className={className} viewBox="-230 -250 460 400" role="img" aria-label="뒤와 왼쪽에서 구멍 뚫린 게이트가 쌓기나무 구조물로 다가오는 그림">
      <Plate dir="back" at={-2.1} cols={3} h={3} holes={back} s={s} color="#2d5bd7" lip="#1e3f9e" />
      <Plate dir="left" at={-2.1} cols={3} h={3} holes={left} s={s} color="#f2b705" lip="#b88900" />
      <Tray w={3} d={3} s={s} />
      {sortedCubes(heights).map(([x, y, z]) => cubeFaces(x, y, z, s, `${x}${y}${z}`))}
    </svg>
  )
}

/** 레벨 썸네일 */
export function LevelArt({ heights, className }: { heights: number[][]; className?: string }) {
  const s = 30
  const d = heights.length
  const w = heights[0].length
  const vb = d === 2 ? '-80 -70 160 155' : '-115 -100 230 215'
  return (
    <svg className={className} viewBox={vb} aria-hidden="true">
      <Tray w={w} d={d} s={s} pad={0.25} />
      {sortedCubes(heights).map(([x, y, z]) => cubeFaces(x, y, z, s, `${x}${y}${z}`))}
    </svg>
  )
}

/** 워드마크용 작은 큐브 */
export function CubeMark() {
  return (
    <svg viewBox="-14 -16 28 30" aria-hidden="true">
      {cubeFaces(-0.5, -0.5, -0.5, 16, 'm')}
    </svg>
  )
}

/** 방향 표지: 게이트가 들어오는 쪽을 가리키는 판 모양 (뒤 = 위로 향한 판, 왼쪽 = 옆으로 향한 판) */
export function DirGlyph({ dir }: { dir: 'back' | 'left' }) {
  return dir === 'back' ? (
    <svg viewBox="0 0 20 20" aria-hidden="true">
      <rect x="2" y="2" width="16" height="5" rx="1.5" fill="currentColor" />
      <path d="M10 18V10M6.5 13.5 10 10l3.5 3.5" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  ) : (
    <svg viewBox="0 0 20 20" aria-hidden="true">
      <rect x="2" y="2" width="5" height="16" rx="1.5" fill="currentColor" />
      <path d="M18 10h-8M13.5 6.5 10 10l3.5 3.5" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}
