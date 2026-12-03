/**
 * CSV 생성. 스프레드시트 수식 실행(CSV 인젝션)을 막기 위해
 * = + - @ 탭 CR 로 시작하는 문자열 셀 앞에 ' 를 붙이고, 모든 셀을 큰따옴표로 감싼다.
 */
export function sanitizeCsvCell(v: unknown): string {
  let s = v === null || v === undefined ? '' : String(v)
  if (typeof v === 'string' && /^[=+\-@\t\r]/.test(s)) s = `'${s}`
  return `"${s.replace(/"/g, '""')}"`
}

export function toCsv(header: string[], rows: unknown[][]): string {
  const lines = [header, ...rows].map((r) => r.map(sanitizeCsvCell).join(','))
  // 엑셀에서 한글이 깨지지 않도록 BOM
  return '﻿' + lines.join('\r\n') + '\r\n'
}
