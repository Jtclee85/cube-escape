import { displayColToWorld } from '../core/projection'
import type { CellRef, Direction, Mask } from '../core/types'

interface Props {
  dir: Direction
  target: Mask
  /** 현재 투영 (힌트 또는 결과 비교용) */
  current?: Mask | null
  /** 결과 화면: 튀어나온 셀 / 부족한 셀 */
  extra?: CellRef[]
  missing?: CellRef[]
  title: string
  compact?: boolean
  testId?: string
}

/**
 * 2D 모양 표시. 각 게이트 쪽에 서서 구조물을 바라본 모습으로 그린다.
 * (열 순서는 projection.ts 의 displayColToWorld 로만 바꾼다)
 *   ■ 목표(구멍)   ✕ 튀어나온 칸   ○ 채우지 못한 칸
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
      let sym = ''
      let label = isTarget ? '구멍' : '막힘'
      if (extraSet.has(key)) {
        cls += ' extra'
        sym = '✕'
        label = '튀어나옴'
      } else if (missSet.has(key)) {
        cls += ' missing'
        sym = '○'
        label = '못 채움'
      } else if (current && isCur) {
        cls += ' cur'
      }
      cells.push(
        <div
          key={key}
          className={cls}
          data-y={y}
          data-col={col}
          aria-label={`${y + 1}층 ${dc + 1}번째 칸: ${label}`}
          role="gridcell"
        >
          {sym}
        </div>,
      )
    }
  }
  return (
    <figure className={`mask ${compact ? 'compact' : ''} mask-${dir}`} data-testid={testId}>
      <figcaption>{title}</figcaption>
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
        <i className="sw target" /> 구멍(목표)
      </span>
      {showResult ? (
        <>
          <span>
            <i className="sw extra">✕</i> 튀어나옴
          </span>
          <span>
            <i className="sw missing">○</i> 못 채움
          </span>
        </>
      ) : (
        <span>
          <i className="sw cur" /> 지금 내 모양
        </span>
      )}
    </div>
  )
}
