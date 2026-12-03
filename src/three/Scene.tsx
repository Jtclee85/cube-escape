import { Canvas, useFrame, useThree, type ThreeEvent } from '@react-three/fiber'
import { Edges, Html, OrbitControls, RoundedBox } from '@react-three/drei'
import { useEffect, useMemo, useRef, useState } from 'react'
import * as THREE from 'three'
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib'
import { ANIMATION_MS, gateProgress, type GameState } from '../core/game'
import type { BoardSize, Cube, Direction, Heights, Mask } from '../core/types'
import { heightsToCubes } from '../core/structure'
import { VIEW_DIRECTIONS, type ViewId } from './views'
import { X } from 'lucide-react'

export type EditMode = 'add' | 'remove' | 'camera'

export interface CameraCommand {
  kind: 'view' | 'zoom' | 'rotate'
  view?: ViewId
  amount?: number
  nonce: number
}

interface SceneProps {
  size: BoardSize
  heights: Heights
  back: Mask
  left: Mask
  game: GameState
  now: () => number
  mode: EditMode
  editable: boolean
  /** 실패 연출에서 강조할 큐브 (튀어나온 원인) */
  culprits: { back: Cube[]; left: Cube[] }
  onColumn: (x: number, z: number) => void
  camera: CameraCommand | null
}

const GATE_TRAVEL = 9
const GATE_THICK = 0.3
const FRAME = 0.6
const COLORS = {
  back: '#2d5bd7',
  backLip: '#1e3f9e',
  left: '#f2b705',
  leftLip: '#b88900',
  fail: '#e5483a',
  failLip: '#b23226',
  cube: '#e7b877',
  sky: '#cdebe3',
  tray: '#1e6b63',
  trayDeep: '#154d47',
  cell: '#2a8277',
  cellAlt: '#2f8b7f',
  ground: '#bfe2d8',
}
const reducedMotion = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches
/** 단풍나무 결: 옆면은 가는 세로 결, 한 장을 모든 큐브가 함께 쓴다 */
let grainTex: THREE.CanvasTexture | null = null
function woodGrain() {
  if (grainTex || typeof document === 'undefined') return grainTex
  const c = document.createElement('canvas')
  c.width = c.height = 256
  const g = c.getContext('2d')!
  g.fillStyle = '#ffffff'
  g.fillRect(0, 0, 256, 256)
  let seed = 7
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647)
  for (let i = 0; i < 46; i++) {
    const x = rnd() * 256
    const w = 0.6 + rnd() * 2.2
    g.strokeStyle = `rgba(120, 72, 28, ${0.05 + rnd() * 0.12})`
    g.lineWidth = w
    g.beginPath()
    g.moveTo(x, 0)
    for (let y = 0; y <= 256; y += 16) g.lineTo(x + Math.sin(y / 40 + i) * (2 + rnd() * 3), y)
    g.stroke()
  }
  grainTex = new THREE.CanvasTexture(c)
  grainTex.colorSpace = THREE.SRGBColorSpace
  grainTex.anisotropy = 4
  return grainTex
}
/** 같은 자리의 큐브는 늘 같은 나뭇결 색 (단조로운 반복 방지) */
function woodTone(x: number, y: number, z: number) {
  const h = Math.sin(x * 12.9898 + y * 78.233 + z * 37.719) * 43758.5453
  const f = h - Math.floor(h)
  return new THREE.Color(COLORS.cube).offsetHSL((f - 0.5) * 0.02, (f - 0.5) * 0.08, (f - 0.5) * 0.06)
}

function boardCenter(size: BoardSize) {
  return new THREE.Vector3(size.w / 2, size.h / 2 - 0.3, size.d / 2)
}

/** 게이트 판정 위치로부터의 거리 계산 (경과 시간 기반, 두 게이트 동일) */
function gateDistance(game: GameState, now: number, dir: Direction, size: BoardSize): number {
  const start = (1 - gateProgress(game.timing, now)) * GATE_TRAVEL
  if (game.phase === 'ready') return GATE_TRAVEL
  if (game.phase === 'playing') return game.timing?.deadlineAt == null ? GATE_TRAVEL : start
  if (game.phase === 'judging') return (1 - game.submitProgress) * GATE_TRAVEL
  // 연출: 처음 35% 동안 판정 위치까지 이동
  const t = game.phase === 'result' ? 1 : Math.min(1, (now - (game.animStartedAt ?? now)) / ANIMATION_MS)
  const from = (1 - game.submitProgress) * GATE_TRAVEL
  const a = Math.min(1, t / 0.35)
  const ease = 1 - (1 - a) * (1 - a)
  const approach = from * (1 - ease)
  if (t <= 0.35) return approach
  const ok = game.timedOut ? false : dir === 'back' ? game.result?.back.ok : game.result?.left.ok
  const success = !game.timedOut && game.result?.success
  if (success) {
    // 통과: 구조물을 지나 반대편으로
    const b = (t - 0.35) / 0.65
    const depth = dir === 'back' ? size.d : size.w
    return -b * (depth + 3)
  }
  if (ok) return 0
  // 실패한 방향: 판정 위치에서 덜컹거림
  const shake = Math.sin(t * 60) * 0.06 * (1 - t)
  return shake
}

function Gate({ dir, mask, size, game, now }: { dir: Direction; mask: Mask; size: BoardSize; game: GameState; now: () => number }) {
  const group = useRef<THREE.Group>(null)
  const material = useMemo(
    () => new THREE.MeshStandardMaterial({ color: COLORS[dir], transparent: true, opacity: 0.94, roughness: 0.55, depthWrite: false }),
    [dir],
  )
  useEffect(() => () => material.dispose(), [material])
  const camera = useThree((st) => st.camera)
  const lip = dir === 'back' ? COLORS.backLip : COLORS.leftLip
  const cols = dir === 'back' ? size.w : size.d
  const H = size.h

  // 게이트 로컬 좌표: u = 마스크 열(월드 인덱스, back→x / left→z), v = y
  const blocks = useMemo(() => {
    const out: { u: number; v: number; su: number; sv: number }[] = []
    for (let y = 0; y < H; y++) for (let c = 0; c < cols; c++) if (!mask[y][c]) out.push({ u: c + 0.5, v: y + 0.5, su: 1, sv: 1 })
    // 테두리
    out.push({ u: -FRAME / 2, v: (H + FRAME) / 2, su: FRAME, sv: H + FRAME })
    out.push({ u: cols + FRAME / 2, v: (H + FRAME) / 2, su: FRAME, sv: H + FRAME })
    out.push({ u: cols / 2, v: H + FRAME / 2, su: cols, sv: FRAME })
    return out
  }, [mask, cols, H])

  useFrame(() => {
    const t = now()
    const dist = gateDistance(game, t, dir, size)
    const plane = -GATE_THICK / 2 - 0.03 - dist
    if (group.current) {
      if (dir === 'back') group.current.position.set(0, 0, plane)
      else group.current.position.set(plane, 0, 0)
    }
    {
      const failed =
        (game.phase === 'animating' || game.phase === 'result') &&
        (game.timedOut || (dir === 'back' ? !game.result?.back.ok : !game.result?.left.ok))
      const showFail = failed && (game.phase === 'result' || (now() - (game.animStartedAt ?? 0)) / ANIMATION_MS > 0.35)
      material.color.set(showFail ? COLORS.fail : COLORS[dir])
      const success = game.phase !== 'playing' && !!game.result?.success && !game.timedOut
      const anim = game.phase === 'result' ? 1 : (now() - (game.animStartedAt ?? 0)) / ANIMATION_MS
      // 카메라가 게이트 뒤쪽에 있으면(뒤 보기·왼쪽 보기) 판을 비춰 보이게 해서 구조물이 가리지 않게 한다
      const behind = dir === 'back' ? camera.position.z < plane : camera.position.x < plane
      const base = behind ? 0.38 : 0.94
      material.opacity = success && anim > 0.8 ? Math.max(0, base * (1 - (anim - 0.8) / 0.2)) : base
    }
  })

  return (
    <group ref={group}>
      {blocks.map((b, i) => {
        const pos: [number, number, number] = dir === 'back' ? [b.u, b.v, 0] : [0, b.v, b.u]
        const scale: [number, number, number] = dir === 'back' ? [b.su, b.sv, GATE_THICK] : [GATE_THICK, b.sv, b.su]
        return (
          <mesh key={i} position={pos} scale={scale} renderOrder={2} material={material} raycast={() => null}>
            <boxGeometry />
            <Edges color={lip} />
          </mesh>
        )
      })}
      <Html
        zIndexRange={[1, 0]}
        position={dir === 'back' ? [cols / 2, H + FRAME + 0.5, 0] : [0, H + FRAME + 0.5, cols / 2]}
        center
        style={{ pointerEvents: 'none' }}
      >
        <div className={`gate-label gate-${dir}`}>{dir === 'back' ? '뒤 게이트' : '왼쪽 게이트'}</div>
      </Html>
    </group>
  )
}

function Board({ size, heights, mode, editable, onColumn, culprits, showCulprits }: {
  size: BoardSize
  heights: Heights
  mode: EditMode
  editable: boolean
  onColumn: (x: number, z: number) => void
  culprits: Cube[]
  showCulprits: boolean
}) {
  const cubes = useMemo(() => heightsToCubes(heights), [heights])
  const culpritKeys = useMemo(() => new Set(culprits.map((c) => `${c.x},${c.y},${c.z}`)), [culprits])
  const multiTouch = useRef(false)
  const gl = useThree((s) => s.gl)
  const [hover, setHover] = useState<{ x: number; z: number } | null>(null)
  // 빠진 큐브는 잠깐 튀어 오르며 사라지게 (연출 전용, 판 상태와 무관)
  const prev = useRef(heights)
  const [removed, setRemoved] = useState<{ key: string; cube: Cube }[]>([])
  useEffect(() => {
    const before = prev.current
    prev.current = heights
    if (reducedMotion || before === heights) return
    const gone: { key: string; cube: Cube }[] = []
    heights.forEach((row, z) =>
      row.forEach((h, x) => {
        for (let y = h; y < (before[z]?.[x] ?? 0); y++) gone.push({ key: `${x},${y},${z}@${performance.now()}`, cube: { x, y, z } })
      }),
    )
    if (!gone.length || gone.length > 6) return
    setRemoved((r) => [...r, ...gone])
    setTimeout(() => setRemoved((r) => r.filter((g) => !gone.includes(g))), 260)
  }, [heights])

  // 두 손가락 제스처(확대·축소) 중에는 배치하지 않는다
  useEffect(() => {
    const el = gl.domElement
    const active = new Set<number>()
    const down = (e: PointerEvent) => {
      active.add(e.pointerId)
      if (active.size > 1) multiTouch.current = true
    }
    const up = (e: PointerEvent) => {
      active.delete(e.pointerId)
      if (active.size === 0) setTimeout(() => (multiTouch.current = false), 0)
    }
    el.addEventListener('pointerdown', down)
    window.addEventListener('pointerup', up)
    window.addEventListener('pointercancel', up)
    return () => {
      el.removeEventListener('pointerdown', down)
      window.removeEventListener('pointerup', up)
      window.removeEventListener('pointercancel', up)
    }
  }, [gl])

  const click = (x: number, z: number, onFloor: boolean) => (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation()
    if (!editable || mode === 'camera' || multiTouch.current || e.delta > 10) return
    if (onFloor && mode === 'remove' && heights[z][x] === 0) return
    onColumn(x, z)
  }
  const hoverOn = (x: number, z: number) => (e: ThreeEvent<PointerEvent>) => {
    e.stopPropagation()
    if (e.pointerType === 'mouse') setHover({ x, z })
  }

  const floor = []
  for (let z = 0; z < size.d; z++)
    for (let x = 0; x < size.w; x++)
      floor.push(
        <mesh
          key={`f${x},${z}`}
          position={[x + 0.5, 0, z + 0.5]}
          rotation={[-Math.PI / 2, 0, 0]}
          onClick={click(x, z, true)}
          onPointerMove={hoverOn(x, z)}
          onPointerOut={() => setHover(null)}
          name={`floor-${x}-${z}`}
        >
          <planeGeometry args={[0.92, 0.92]} />
          <meshStandardMaterial color={(x + z) % 2 ? COLORS.cellAlt : COLORS.cell} roughness={0.8} />
        </mesh>,
      )

  const showGhost = editable && hover && mode === 'add' && heights[hover.z][hover.x] < size.h
  const showRemove = editable && hover && mode === 'remove' && heights[hover.z][hover.x] > 0

  return (
    <group>
      <mesh position={[size.w / 2, -0.16, size.d / 2]} receiveShadow raycast={() => null}>
        <boxGeometry args={[size.w + 0.5, 0.3, size.d + 0.5]} />
        <meshStandardMaterial color={COLORS.tray} roughness={0.7} />
      </mesh>
      <group position={[0, 0.005, 0]}>{floor}</group>
      {cubes.map((c) => {
        const isCulprit = showCulprits && culpritKeys.has(`${c.x},${c.y},${c.z}`)
        const isTopRemove = showRemove && hover && hover.x === c.x && hover.z === c.z && c.y === heights[c.z][c.x] - 1
        return (
          <WoodCube
            key={`${c.x},${c.y},${c.z}`}
            cube={c}
            tint={isCulprit ? 'culprit' : isTopRemove ? 'remove' : null}
            onClick={click(c.x, c.z, false)}
            onPointerMove={hoverOn(c.x, c.z)}
            onPointerOut={() => setHover(null)}
          />
        )
      })}
      {removed.map((r) => (
        <PopOut key={r.key} cube={r.cube} />
      ))}
      {showGhost && hover && (
        <mesh position={[hover.x + 0.5, heights[hover.z][hover.x] + 0.5, hover.z + 0.5]} raycast={() => null}>
          <boxGeometry args={[0.96, 0.96, 0.96]} />
          <meshStandardMaterial color="#fbfcfa" transparent opacity={0.5} depthWrite={false} />
          <Edges color={COLORS.tray} />
        </mesh>
      )}
    </group>
  )
}

/** 바닥 방향 표시: 뒤·왼쪽 띠와 네 방향 글자 (카메라를 돌려도 고정) */
function DirectionMarks({ size }: { size: BoardSize }) {
  const { w, d } = size
  return (
    <group>
      <mesh position={[w / 2, -0.005, -0.55]} rotation={[-Math.PI / 2, 0, 0]} raycast={() => null}>
        <planeGeometry args={[w + 0.5, 0.36]} />
        <meshStandardMaterial color={COLORS.back} />
      </mesh>
      <mesh position={[-0.55, -0.005, d / 2]} rotation={[-Math.PI / 2, 0, 0]} raycast={() => null}>
        <planeGeometry args={[0.36, d + 0.5]} />
        <meshStandardMaterial color={COLORS.left} />
      </mesh>
      <mesh position={[w / 2, -0.32, d / 2]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow raycast={() => null}>
        <circleGeometry args={[120, 64]} />
        <meshBasicMaterial color={COLORS.ground} />
      </mesh>
      <Html zIndexRange={[1, 0]} position={[w / 2, 0, -1.25]} center style={{ pointerEvents: 'none' }}>
        <div className="floor-label back">뒤</div>
      </Html>
      <Html zIndexRange={[1, 0]} position={[-1.25, 0, d / 2]} center style={{ pointerEvents: 'none' }}>
        <div className="floor-label left">왼쪽</div>
      </Html>
      <Html zIndexRange={[1, 0]} position={[w / 2, 0, d + 0.9]} center style={{ pointerEvents: 'none' }}>
        <div className="floor-label">앞</div>
      </Html>
      <Html zIndexRange={[1, 0]} position={[w + 0.9, 0, d / 2]} center style={{ pointerEvents: 'none' }}>
        <div className="floor-label">오른쪽</div>
      </Html>
    </group>
  )
}

/** 나무 큐브: 놓일 때 위에서 톡 떨어져 살짝 눌렸다 돌아온다 */
function WoodCube({
  cube,
  tint,
  onClick,
  onPointerMove,
  onPointerOut,
}: {
  cube: Cube
  tint: 'culprit' | 'remove' | null
  onClick: (e: ThreeEvent<MouseEvent>) => void
  onPointerMove: (e: ThreeEvent<PointerEvent>) => void
  onPointerOut: () => void
}) {
  const ref = useRef<THREE.Group>(null)
  const born = useRef(performance.now())
  const settled = useRef(reducedMotion)
  const tone = useMemo(() => woodTone(cube.x, cube.y, cube.z), [cube.x, cube.y, cube.z])
  useFrame(() => {
    if (settled.current || !ref.current) return
    const t = (performance.now() - born.current) / 1000
    const g = ref.current
    if (t < 0.14) {
      // 낙하
      const k = t / 0.14
      g.position.y = (1 - k * k) * 0.7
      g.scale.set(1, 1, 1)
    } else if (t < 0.34) {
      // 안착: 감쇠 진동으로 살짝 눌림
      const k = (t - 0.14) / 0.2
      const sq = Math.sin(k * Math.PI * 2) * 0.09 * (1 - k)
      g.position.y = 0
      g.scale.set(1 + sq * 0.5, 1 - sq, 1 + sq * 0.5)
    } else {
      g.position.y = 0
      g.scale.set(1, 1, 1)
      settled.current = true
    }
  })
  const color = tint === 'culprit' ? COLORS.fail : tint === 'remove' ? '#f3a79f' : tone
  return (
    <group position={[cube.x + 0.5, cube.y + 0.5, cube.z + 0.5]}>
      <group ref={ref} position={[0, settled.current ? 0 : 0.7, 0]}>
        <RoundedBox args={[0.96, 0.96, 0.96]} radius={0.07} smoothness={3} castShadow receiveShadow onClick={onClick} onPointerMove={onPointerMove} onPointerOut={onPointerOut}>
          <meshStandardMaterial color={color} map={tint ? null : woodGrain()} roughness={0.62} />
        </RoundedBox>
      </group>
      {tint === 'culprit' && (
        <Html zIndexRange={[1, 0]} center style={{ pointerEvents: 'none' }}>
          <div className="culprit-mark" aria-label="튀어나온 큐브">
            <X aria-hidden strokeWidth={3.5} />
          </div>
        </Html>
      )}
    </group>
  )
}

/** 빠진 큐브: 위로 튀며 작아진다 (클릭 불가 장식) */
function PopOut({ cube }: { cube: Cube }) {
  const ref = useRef<THREE.Mesh>(null)
  const born = useRef(performance.now())
  const mat = useRef<THREE.MeshStandardMaterial>(null)
  useFrame(() => {
    const k = Math.min(1, (performance.now() - born.current) / 240)
    if (ref.current) {
      ref.current.position.y = cube.y + 0.5 + k * 0.6
      ref.current.scale.setScalar(1 - k * 0.7)
    }
    if (mat.current) mat.current.opacity = 1 - k
  })
  return (
    <RoundedBox ref={ref} args={[0.96, 0.96, 0.96]} radius={0.07} smoothness={3} position={[cube.x + 0.5, cube.y + 0.5, cube.z + 0.5]} raycast={() => null}>
      <meshStandardMaterial ref={mat} color={woodTone(cube.x, cube.y, cube.z)} map={woodGrain()} transparent depthWrite={false} />
    </RoundedBox>
  )
}

/** 성공하면 구조물이 통통 두 번 뛴다 */
function SuccessHop({ game, now, children }: { game: GameState; now: () => number; children: React.ReactNode }) {
  const ref = useRef<THREE.Group>(null)
  useFrame(() => {
    if (!ref.current) return
    const success = game.phase === 'animating' && !!game.result?.success && !game.timedOut
    if (!success || reducedMotion) {
      ref.current.position.y = 0
      return
    }
    const t = (now() - (game.animStartedAt ?? 0)) / ANIMATION_MS
    const k = (t - 0.62) / 0.38
    ref.current.position.y = k > 0 && k < 1 ? Math.abs(Math.sin(k * Math.PI * 2)) * 0.35 * (1 - k * 0.5) : 0
  })
  return <group ref={ref}>{children}</group>
}

function CameraRig({ size, command, mode }: { size: BoardSize; command: CameraCommand | null; mode: EditMode }) {
  const controls = useRef<OrbitControlsImpl>(null)
  const camera = useThree((s) => s.camera)
  const anim = useRef<{ from: THREE.Vector3; to: THREE.Vector3; start: number } | null>(null)
  const center = useMemo(() => boardCenter(size), [size])
  const view = useThree((s) => s.size)
  // 넓은 화면: 왼쪽 목표 카드 열을 피해 보드를 오른쪽 빈 무대 가운데에 둔다
  useEffect(() => {
    const cam = camera as THREE.PerspectiveCamera
    if (view.width >= 900) cam.setViewOffset(view.width, view.height, -Math.min(140, view.width * 0.09), view.height * 0.03, view.width, view.height)
    else cam.clearViewOffset()
    cam.updateProjectionMatrix()
  }, [camera, view.width, view.height])
  const aspect = useThree((s) => s.size.width / Math.max(1, s.size.height))
  // 좁은(세로) 화면일수록 멀리서 찍어 트레이와 다가오는 게이트가 화면 안에 들어오게
  const baseDist = (Math.max(size.w, size.d, size.h) * 2.9 + 4.5) * (aspect < 1.6 ? 1 + (1.6 - aspect) * 0.35 : 1)

  useEffect(() => {
    const o = VIEW_DIRECTIONS.home.offset
    camera.position.copy(center).add(new THREE.Vector3(...o).normalize().multiplyScalar(baseDist))
    camera.lookAt(center)
  }, [camera, center, baseDist])

  useEffect(() => {
    if (!command || !controls.current) return
    const target = controls.current.target
    const cur = camera.position.clone()
    let to = cur.clone()
    if (command.kind === 'view' && command.view) {
      target.copy(center)
      to = center.clone().add(new THREE.Vector3(...VIEW_DIRECTIONS[command.view].offset).normalize().multiplyScalar(baseDist))
    } else if (command.kind === 'zoom') {
      const v = cur.clone().sub(target)
      const len = THREE.MathUtils.clamp(v.length() * (command.amount ?? 1), 4, 40)
      to = target.clone().add(v.setLength(len))
    } else if (command.kind === 'rotate') {
      const v = cur.clone().sub(target)
      v.applyAxisAngle(new THREE.Vector3(0, 1, 0), command.amount ?? 0)
      to = target.clone().add(v)
    }
    anim.current = { from: cur, to, start: performance.now() }
  }, [command, camera, center, baseDist])

  useFrame(() => {
    const a = anim.current
    if (!a || !controls.current) return
    const t = Math.min(1, (performance.now() - a.start) / 350)
    const e = t * (2 - t)
    camera.position.lerpVectors(a.from, a.to, e)
    controls.current.update()
    if (t >= 1) anim.current = null
  })

  return (
    <OrbitControls
      ref={controls}
      makeDefault
      target={center}
      enablePan={false}
      enableRotate={mode === 'camera'}
      enableZoom
      minDistance={4}
      maxDistance={45}
      maxPolarAngle={Math.PI / 2 - 0.05}
      touches={{ ONE: THREE.TOUCH.ROTATE, TWO: THREE.TOUCH.DOLLY_PAN }}
    />
  )
}

export default function Scene(props: SceneProps) {
  const { size, game } = props
  const showCulprits = (game.phase === 'animating' && (props.now() - (game.animStartedAt ?? 0)) / ANIMATION_MS > 0.35) || game.phase === 'result'
  const [, force] = useState(0)
  // 실패 표시 시점에 React 트리를 갱신 (연출 35% 지점)
  useEffect(() => {
    if (game.phase !== 'animating') return
    const id = setTimeout(() => force((n) => n + 1), ANIMATION_MS * 0.36)
    return () => clearTimeout(id)
  }, [game.phase])

  const culprits = useMemo(() => [...props.culprits.back, ...props.culprits.left], [props.culprits])

  return (
    <Canvas
      shadows={{ type: THREE.PCFShadowMap }}
      flat
      camera={{ fov: 40, near: 0.1, far: 200, position: [10, 9, 12] }}
      dpr={[1, 2]}
      className={`scene mode-${props.mode}`}
      data-testid="scene"
      onCreated={({ gl }) => gl.setClearColor(COLORS.sky)}
    >
      <hemisphereLight args={['#ffffff', '#9cc9bd', 1.15]} />
      <directionalLight position={[7, 13, 9]} intensity={1.8} castShadow shadow-mapSize={[1024, 1024]} shadow-bias={-0.0004}>
        <orthographicCamera attach="shadow-camera" args={[-8, 8, 8, -8, 0.5, 40]} />
      </directionalLight>
      <directionalLight position={[-6, 6, -4]} intensity={0.35} />
      <DirectionMarks size={size} />
      <SuccessHop game={game} now={props.now}>
        <Board
          size={size}
          heights={props.heights}
          mode={props.mode}
          editable={props.editable}
          onColumn={props.onColumn}
          culprits={culprits}
          showCulprits={showCulprits}
        />
      </SuccessHop>
      <Gate dir="back" mask={props.back} size={size} game={game} now={props.now} />
      <Gate dir="left" mask={props.left} size={size} game={game} now={props.now} />
      <CameraRig size={size} command={props.camera} mode={props.mode} />
    </Canvas>
  )
}
