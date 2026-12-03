import type { Direction } from '../core/types'

export type ViewId = Direction | 'home' | 'top'

/**
 * 시점 버튼이 사용하는 카메라 방향 (보드 중심에서 카메라까지의 방향 벡터).
 * 뒤 보기: 카메라가 z 가 작은 쪽에 서서 +z 방향을 본다 → 2D '뒤 목표'와 같은 모습.
 * 왼쪽 보기: 카메라가 x 가 작은 쪽에 서서 +x 방향을 본다 → 2D '왼쪽 목표'와 같은 모습.
 */
export const VIEW_DIRECTIONS: Record<ViewId, { offset: [number, number, number]; label: string }> = {
  home: { offset: [0.95, 0.68, 1.25], label: '기본 시점' },
  back: { offset: [0, 0.18, -1], label: '뒤에서 보기' },
  left: { offset: [-1, 0.18, 0], label: '왼쪽에서 보기' },
  top: { offset: [0, 1, 0.02], label: '위에서 보기' },
}
