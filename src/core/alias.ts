/** 자동 생성 비식별 별칭: "형용사 동물 숫자" (예: 용감한 수달 27) */
export const ALIAS_ADJECTIVES = [
  '용감한', '반짝이는', '느긋한', '씩씩한', '재빠른', '다정한', '호기심 많은', '꼼꼼한', '즐거운', '든든한',
  '상냥한', '슬기로운', '날쌘', '차분한', '명랑한', '부지런한', '힘찬', '신나는', '똑똑한', '포근한',
]
export const ALIAS_ANIMALS = [
  '수달', '다람쥐', '고래', '펭귄', '여우', '부엉이', '판다', '거북', '돌고래', '코알라',
  '호랑이', '토끼', '고슴도치', '해달', '너구리', '참새', '두루미', '사슴', '물개', '나무늘보',
]

export function generateAlias(randomInt: (max: number) => number): string {
  const a = ALIAS_ADJECTIVES[randomInt(ALIAS_ADJECTIVES.length)]
  const b = ALIAS_ANIMALS[randomInt(ALIAS_ANIMALS.length)]
  const n = 10 + randomInt(90)
  return `${a} ${b} ${n}`
}
