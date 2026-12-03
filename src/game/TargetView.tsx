import { displayColToWorld } from '../core/projection'
import type { CellRef, Direction, Mask } from '../core/types'
import { DirGlyph } from '../ui/art'
import { Circle, X } from 'lucide-react'
import type { ReactNode } from 'react'

interface Props {
  dir: Direction
  target: Mask
  /** 현재 투영 (힌트): 구멍을 채우면 나무, 판에 부딪히면 사선 */
  current?: Mask | null
  /** 결과: 튀어나온 칸 ✕ / 못 채운 칸 ○ */
  extra?: CellRef[]
  missing?: CellRef[]
  title: string
  compact?: boolean
  testId?: string
}

/**
 * 펀치 카드: 게이트 판을 그 게이트 쪽에서 바라본 모습. 구멍(목표)은 판이 뚫려 하늘이 보인다.
 * 열 순서는 projection.ts 의 displayColToWorld 로만 바꾼다 (3D '뒤 보기'·'왼쪽 보기'와 같음).
 */
export function MaskGrid({ dir, target, current, extra = [], missing = [], title, compact, testId }: Props) {
  const rows = target.length
  const cols = target[0]?.length ?? 0
  const extraSet = new Set(extra.map((c) => `${c.y},${c.col}`))
  const missSet = new Set(missing.map((c) => `${c.y},${c.col}`))
  const cells = []
  for (let r = 0; r < rows; r++) {
    const y = rows - 1 - r
    for (let dc = 0; dc < cols; dc++) {
      const col = displayColToWorld(dc, cols, dir)
      const key = `${y},${col}`
      const isTarget = !!target[y][col]
      const isCur = !!current?.[y]?.[col]
      let cls = isTarget ? 'cell target' : 'cell'
      let sym: ReactNode = null
      let label = isTarget ? '구멍' : '막힘'
      if (extraSet.has(key)) {
        cls += ' extra'
        sym = <X aria-hidden strokeWidth={3} />
        label = '튀어나옴'
      } else if (missSet.has(key)) {
        cls += ' missing'
        sym = <Circle aria-hidden strokeWidth={3} />
        label = '못 채움'
      } else if (current && isCur) {
        cls += ' cur'
        label += isTarget ? ', 채움' : ', 부딪힘'
      }
      cells.push(
        <div key={key} className={cls} data-y={y} data-col={col} aria-label={`${y + 1}층 ${dc + 1}번째 칸: ${label}`} role="gridcell">
          {sym}
        </div>,
      )
    }
  }
  return (
    <figure className={`mask ${compact ? 'compact' : ''} mask-${dir}`} data-testid={testId}>
      <figcaption>
        <DirGlyph dir={dir} />
        {title}
      </figcaption>
      <div className="grid" role="grid" style={{ gridTemplateColumns: `repeat(${cols}, 1fr)` }}>
        {cells}
      </div>
    </figure>
  )
}

export function Legend({ showResult }: { showResult: boolean }) {
  return (
    <div className="legend" aria-label="기호 안내">
      <span>
        <i className="sw target" /> 구멍
      </span>
      {showResult ? (
        <>
          <span>
            <i className="sw extra">
              <X aria-hidden strokeWidth={3} />
            </i> 튀어나옴
          </span>
          <span>
            <i className="sw missing">
              <Circle aria-hidden strokeWidth={3} />
            </i> 못 채움
          </span>
        </>
      ) : (
        <>
          <span>
            <i className="sw cur" /> 내 모양
          </span>
          <span>
            <i className="sw hit" /> 부딪힘
          </span>
        </>
      )}
    </div>
  )
}
