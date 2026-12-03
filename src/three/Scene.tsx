import { Canvas, useFrame, useThree, type ThreeEvent } from '@react-three/fiber'
import { Edges, Html, OrbitControls } from '@react-three/drei'
import { useEffect, useMemo, useRef, useState } from 'react'
import * as THREE from 'three'
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib'
import { ANIMATION_MS, gateProgress, type GameState } from '../core/game'
import type { BoardSize, Cube, Direction, Heights, Mask } from '../core/types'
import { heightsToCubes } from '../core/structure'
import { VIEW_DIRECTIONS, type ViewId } from './views'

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
  back: '#2f6fd6',
  left: '#e07b1a',
  fail: '#d63333',
  cube: '#e9c48a',
  cubeEdge: '#7a5a2b',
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
    () => new THREE.MeshStandardMaterial({ color: COLORS[dir], transparent: true, opacity: 0.72, depthWrite: false }),
    [dir],
  )
  useEffect(() => () => material.dispose(), [material])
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
      material.opacity = success && anim > 0.8 ? Math.max(0, 0.72 * (1 - (anim - 0.8) / 0.2)) : 0.72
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
            <Edges color="#ffffff" />
          </mesh>
        )
      })}
      <Html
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
          <planeGeometry args={[0.96, 0.96]} />
          <meshStandardMaterial color={(x + z) % 2 ? '#cfe3c8' : '#bcd8b3'} />
        </mesh>,
      )

  const showGhost = editable && hover && mode === 'add' && heights[hover.z][hover.x] < size.h
  const showRemove = editable && hover && mode === 'remove' && heights[hover.z][hover.x] > 0

  return (
    <group>
      {floor}
      {cubes.map((c) => {
        const isCulprit = showCulprits && culpritKeys.has(`${c.x},${c.y},${c.z}`)
        const isTopRemove = showRemove && hover && hover.x === c.x && hover.z === c.z && c.y === heights[c.z][c.x] - 1
        return (
          <mesh
            key={`${c.x},${c.y},${c.z}`}
            position={[c.x + 0.5, c.y + 0.5, c.z + 0.5]}
            onClick={click(c.x, c.z, false)}
            onPointerMove={hoverOn(c.x, c.z)}
            onPointerOut={() => setHover(null)}
            castShadow
          >
            <boxGeometry args={[0.98, 0.98, 0.98]} />
            <meshStandardMaterial color={isCulprit ? COLORS.fail : isTopRemove ? '#f08a8a' : COLORS.cube} />
            <Edges color={isCulprit ? '#5c0000' : COLORS.cubeEdge} />
            {isCulprit && (
              <Html center style={{ pointerEvents: 'none' }}>
                <div className="culprit-mark" aria-label="튀어나온 큐브">✕</div>
              </Html>
            )}
          </mesh>
        )
      })}
      {showGhost && hover && (
        <mesh position={[hover.x + 0.5, heights[hover.z][hover.x] + 0.5, hover.z + 0.5]} raycast={() => null}>
          <boxGeometry args={[0.98, 0.98, 0.98]} />
          <meshStandardMaterial color="#7fc97f" transparent opacity={0.45} depthWrite={false} />
        </mesh>
      )}
    </group>
  )
}

/** 바닥 방향 표시: 뒤·왼쪽·앞·오른쪽 (카메라를 돌려도 고정) */
function DirectionMarks({ size }: { size: BoardSize }) {
  const { w, d } = size
  return (
    <group>
      <mesh position={[w / 2, -0.01, -0.35]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[w, 0.5]} />
        <meshBasicMaterial color={COLORS.back} />
      </mesh>
      <mesh position={[-0.35, -0.01, d / 2]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[0.5, d]} />
        <meshBasicMaterial color={COLORS.left} />
      </mesh>
      <mesh position={[w / 2, -0.02, d / 2]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[w + 30, d + 30]} />
        <meshStandardMaterial color="#eef3f7" />
      </mesh>
      <Html position={[w / 2, 0, -1.1]} center style={{ pointerEvents: 'none' }}>
        <div className="floor-label back">▲ 뒤</div>
      </Html>
      <Html position={[-1.1, 0, d / 2]} center style={{ pointerEvents: 'none' }}>
        <div className="floor-label left">◀ 왼쪽</div>
      </Html>
      <Html position={[w / 2, 0, d + 0.8]} center style={{ pointerEvents: 'none' }}>
        <div className="floor-label">앞 ▼</div>
      </Html>
      <Html position={[w + 0.8, 0, d / 2]} center style={{ pointerEvents: 'none' }}>
        <div className="floor-label">오른쪽 ▶</div>
      </Html>
    </group>
  )
}

function CameraRig({ size, command, mode }: { size: BoardSize; command: CameraCommand | null; mode: EditMode }) {
  const controls = useRef<OrbitControlsImpl>(null)
  const camera = useThree((s) => s.camera)
  const anim = useRef<{ from: THREE.Vector3; to: THREE.Vector3; start: number } | null>(null)
  const center = useMemo(() => boardCenter(size), [size])
  const baseDist = Math.max(size.w, size.d, size.h) * 2.8 + 3.5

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
      maxDistance={40}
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
      shadows
      camera={{ fov: 40, near: 0.1, far: 200, position: [10, 9, 12] }}
      dpr={[1, 2]}
      className={`scene mode-${props.mode}`}
      data-testid="scene"
      onCreated={({ gl }) => gl.setClearColor('#dfeaf3')}
    >
      <ambientLight intensity={0.75} />
      <directionalLight position={[6, 12, 8]} intensity={1.3} castShadow />
      <directionalLight position={[-6, 6, -4]} intensity={0.4} />
      <DirectionMarks size={size} />
      <Board
        size={size}
        heights={props.heights}
        mode={props.mode}
        editable={props.editable}
        onColumn={props.onColumn}
        culprits={culprits}
        showCulprits={showCulprits}
      />
      <Gate dir="back" mask={props.back} size={size} game={game} now={props.now} />
      <Gate dir="left" mask={props.left} size={size} game={game} now={props.now} />
      <CameraRig size={size} command={props.camera} mode={props.mode} />
    </Canvas>
  )
}
