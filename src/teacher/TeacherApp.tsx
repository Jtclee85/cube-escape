import type { Session } from '@supabase/supabase-js'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { toCsv } from '../core/csv'
import {
  DEFAULT_TIME_LIMIT_SEC,
  DIFFICULTIES,
  DIFFICULTY_IDS,
  MAX_TIME_LIMIT_SEC,
  MIN_TIME_LIMIT_SEC,
  isDifficultyId,
  type DifficultyId,
} from '../core/difficulty'
import type { Target } from '../core/types'
import { MaskGrid } from '../game/TargetView'
import { teacherApi } from '../lib/api'
import { navigate } from '../lib/router'
import { supabase } from '../lib/supabase'
import { CubeMark } from '../ui/art'
import { ChevronLeft, Download, KeyRound, LogOut, Mail, Play, Radio, CircleStop, Trash2, Users } from 'lucide-react'

function Console({ children, right, back }: { children: React.ReactNode; right?: React.ReactNode; back?: React.ReactNode }) {
  return (
    <div className="console">
      <header className="console-bar">
        <button className="wordmark" onClick={() => navigate('/')} aria-label="처음 화면으로">
          <CubeMark />
          쌓기나무 탈출
        </button>
        <div className="account">{right}</div>
      </header>
      <main className="console-main">
        {back}
        {children}
      </main>
    </div>
  )
}

export default function TeacherApp() {
  const [session, setSession] = useState<Session | null>(null)
  const [ready, setReady] = useState(false)

  useEffect(() => {
    if (!supabase) {
      setReady(true)
      return
    }
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session)
      setReady(true)
    })
    const { data } = supabase.auth.onAuthStateChange((_e, s) => setSession(s))
    return () => data.subscription.unsubscribe()
  }, [])

  if (!supabase) {
    return (
      <Console>
        <div className="sheet narrow">
        <h1>교사 로그인</h1>
        <p className="notice" data-testid="teacher-not-configured">
          교사 기능이 아직 설정되지 않았어요. 배포 관리자가 <code>VITE_SUPABASE_URL</code>, <code>VITE_SUPABASE_ANON_KEY</code> 와 서버 환경 변수를
          설정해야 해요 (README 참고). 설정 전에는 연습장(데모 모드)만 쓸 수 있어요.
        </p>
        </div>
      </Console>
    )
  }
  if (!ready)
    return (
      <Console>
        <p className="loading">불러오는 중…</p>
      </Console>
    )
  if (!session) return <Login />
  return <Dashboard session={session} />
}

function Login() {
  const [email, setEmail] = useState('')
  const [sent, setSent] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    setBusy(true)
    setError(null)
    const { error } = await supabase!.auth.signInWithOtp({
      email: email.trim(),
      options: { emailRedirectTo: `${location.origin}/teacher` },
    })
    setBusy(false)
    if (error) setError('메일을 보내지 못했어요: ' + error.message)
    else setSent(true)
  }
  return (
    <Console>
      <div className="sheet narrow">
        <h1>교사 로그인</h1>
        {sent ? (
          <div data-testid="magic-sent">
            <h2 className="with-icon">
              <Mail aria-hidden /> 메일을 확인하세요
            </h2>
            <p>
              <b>{email}</b>(으)로 로그인 링크를 보냈어요. 링크를 누르면 이 화면으로 돌아와 로그인돼요.
            </p>
            <button onClick={() => setSent(false)}>다른 주소로 다시 보내기</button>
          </div>
        ) : (
          <form onSubmit={submit} className="form-grid">
            <label htmlFor="email" style={{ flex: '1 1 260px' }}>
              학교 이메일
              <input id="email" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" />
            </label>
            <button className="primary" disabled={busy}>
              {busy ? '보내는 중…' : '로그인 링크 받기'}
            </button>
          </form>
        )}
        {error && <p className="error">{error}</p>}
        <p className="small">비밀번호 없이 메일로 받은 링크로 로그인해요. 학생은 로그인하지 않고 학급코드로만 들어와요.</p>
      </div>
    </Console>
  )
}

interface ClassSummary {
  id: string
  name: string
  joinCode: string | null
  studentCount: number
  missionActive: boolean
}

function Dashboard({ session }: { session: Session }) {
  const api = useMemo(() => teacherApi(session.access_token), [session.access_token])
  const [classes, setClasses] = useState<ClassSummary[] | null>(null)
  const [selected, setSelected] = useState<string | null>(null)
  const [name, setName] = useState('')
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(async () => {
    try {
      const r = await api.call<{ classes: ClassSummary[] }>('listClasses')
      setClasses(r.classes)
      setError(null)
    } catch (e) {
      setError(e instanceof Error ? e.message : '불러오지 못했어요.')
    }
  }, [api])
  useEffect(() => {
    void load()
  }, [load])

  const account = (
    <>
      <span className="email">{session.user.email}</span>
      <button onClick={() => supabase!.auth.signOut()}>
        <LogOut aria-hidden /> 로그아웃
      </button>
    </>
  )

  if (selected)
    return (
      <ClassDetail
        account={account}
        api={api}
        classId={selected}
        onBack={() => {
          setSelected(null)
          void load()
        }}
      />
    )

  return (
    <Console right={account}>
      <h1>내 학급</h1>
      {error && <p className="error">{error}</p>}
      <div className="console-grid">
        <form
          className="sheet"
          onSubmit={async (e) => {
            e.preventDefault()
            try {
              await api.call('createClass', { name })
              setName('')
              void load()
            } catch (err) {
              setError(err instanceof Error ? err.message : '만들지 못했어요.')
            }
          }}
        >
          <h2>새 학급</h2>
          <div className="form-grid">
            <label htmlFor="cname" style={{ flex: '1 1 200px' }}>
              학급 이름
              <input id="cname" value={name} maxLength={40} onChange={(e) => setName(e.target.value)} placeholder="예: 5학년 2반" data-testid="class-name" />
            </label>
            <button className="primary" disabled={!name.trim()} data-testid="create-class">
              만들기
            </button>
          </div>
        </form>
        <section className="sheet">
          <h2>학급 목록</h2>
          {classes === null && <p className="loading">불러오는 중…</p>}
          {classes?.length === 0 && <p>아직 학급이 없어요. 왼쪽에서 만들어 보세요.</p>}
          {classes?.map((c) => (
            <div key={c.id} className="class-row">
              <div>
                <b>{c.name}</b>
                <div className="small">
                  코드 {c.joinCode ?? '없음'} · 학생 {c.studentCount}명{c.missionActive ? ' · 미션 진행 중' : ''}
                </div>
              </div>
              <button className="primary" onClick={() => setSelected(c.id)} data-testid="open-class">
                열기
              </button>
            </div>
          ))}
        </section>
      </div>
    </Console>
  )
}

interface Detail {
  class: { id: string; name: string; joinCode: string | null }
  serverNow: string
  presenceWindowSec: number
  students: { id: string; alias: string; joinedAt: string; lastSeenAt: string; revoked: boolean; recent: boolean }[]
  missions: {
    id: string
    difficulty: string
    status: 'active' | 'closed'
    timeLimitSec: number | null
    showHint: boolean
    createdAt: string
    target: Target
  }[]
  results: {
    studentId: string
    missionId: string
    attempts: number
    successes: number
    timeouts: number
    bestMs: number | null
    firstSuccessMs: number | null
    inProgress: boolean
  }[]
}

const sec = (ms: number | null) => (ms === null ? '-' : (ms / 1000).toFixed(1))

function ago(serverNow: string, t: string) {
  const s = Math.max(0, Math.round((new Date(serverNow).getTime() - new Date(t).getTime()) / 1000))
  if (s < 60) return `${s}초 전`
  if (s < 3600) return `${Math.floor(s / 60)}분 전`
  return `${Math.floor(s / 3600)}시간 전`
}

function ClassDetail({ api, classId, onBack, account }: { api: ReturnType<typeof teacherApi>; classId: string; onBack: () => void; account: React.ReactNode }) {
  const [d, setD] = useState<Detail | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [difficulty, setDifficulty] = useState<DifficultyId>('easy')
  const [noLimit, setNoLimit] = useState(false)
  const [limit, setLimit] = useState(DEFAULT_TIME_LIMIT_SEC)
  const [hint, setHint] = useState(DIFFICULTIES.easy.defaultHint)
  const [missionFilter, setMissionFilter] = useState<string>('all')

  const load = useCallback(async () => {
    try {
      setD(await api.call<Detail>('classDetail', { classId }))
      setError(null)
    } catch (e) {
      setError(e instanceof Error ? e.message : '불러오지 못했어요.')
    }
  }, [api, classId])
  useEffect(() => {
    void load()
    const id = setInterval(load, 5000)
    return () => clearInterval(id)
  }, [load])

  const act = async (action: string, extra: Record<string, unknown> = {}, confirmMsg?: string) => {
    if (confirmMsg && !confirm(confirmMsg)) return
    setBusy(true)
    try {
      await api.call(action, { classId, ...extra })
      await load()
    } catch (e) {
      setError(e instanceof Error ? e.message : '실패했어요.')
    } finally {
      setBusy(false)
    }
  }

  if (!d) return <Console right={account}>{error ? <p className="error">{error}</p> : <p className="loading">불러오는 중…</p>}</Console>
  const active = d.missions.find((m) => m.status === 'active')
  const missionNo = new Map(d.missions.map((m, i) => [m.id, d.missions.length - i]))
  const alias = new Map(d.students.map((s) => [s.id, s.alias]))

  const rows = d.results.filter((r) => missionFilter === 'all' || r.missionId === missionFilter)
  // 학생별 집계
  const perStudent = d.students.map((s) => {
    const rs = rows.filter((r) => r.studentId === s.id)
    const attempts = rs.reduce((a, r) => a + r.attempts, 0)
    const successes = rs.reduce((a, r) => a + r.successes, 0)
    const bests = rs.map((r) => r.bestMs).filter((v): v is number => v !== null)
    return { s, attempts, successes, best: bests.length ? Math.min(...bests) : null, inProgress: rs.some((r) => r.inProgress) }
  })

  const downloadCsv = () => {
    const header = ['별칭', '미션 번호', '난이도', '미션 시작', '도전 횟수', '성공 횟수', '시간 초과', '성공률(%)', '최고 기록(초)', '첫 성공 풀이 시간(초)']
    const body = d.results.map((r) => {
      const m = d.missions.find((x) => x.id === r.missionId)
      return [
        alias.get(r.studentId) ?? '(삭제됨)',
        missionNo.get(r.missionId) ?? '',
        m && isDifficultyId(m.difficulty) ? DIFFICULTIES[m.difficulty].label : m?.difficulty ?? '',
        m ? new Date(m.createdAt).toLocaleString('ko-KR') : '',
        r.attempts,
        r.successes,
        r.timeouts,
        r.attempts ? Math.round((r.successes / r.attempts) * 100) : 0,
        sec(r.bestMs),
        sec(r.firstSuccessMs),
      ]
    })
    const blob = new Blob([toCsv(header, body)], { type: 'text/csv;charset=utf-8' })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = `cube-escape-results-${new Date().toISOString().slice(0, 10)}.csv`
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 1000)
  }

  const diffLabel = (id: string) => (isDifficultyId(id) ? DIFFICULTIES[id].label : id)
  const recentCount = d.students.filter((s) => s.recent && !s.revoked).length

  return (
    <Console
      right={account}
      back={
        <button className="link" onClick={onBack}>
          <ChevronLeft aria-hidden /> 학급 목록
        </button>
      }
    >
      <h1>{d.class.name}</h1>
      {error && <p className="error">{error}</p>}
      <div className="console-grid">
        <div>
          <section className="sheet">
            <div className="sheet-head">
              <h2 className="with-icon">
                <KeyRound aria-hidden /> 학급코드
              </h2>
            </div>
            {d.class.joinCode ? (
              <div className="code-cubes" data-testid="join-code" aria-label={`학급코드 ${d.class.joinCode.split('').join(' ')}`}>
                {d.class.joinCode.split('').map((ch, i) => (
                  <span key={i}>{ch}</span>
                ))}
              </div>
            ) : (
              <p>활성 코드가 없어요. 발급하면 학생이 들어올 수 있어요.</p>
            )}
            <div className="row">
              <button className="primary" disabled={busy} onClick={() => act('issueCode', {}, d.class.joinCode ? '새 코드를 발급하면 이전 코드로는 더 이상 입장할 수 없어요. 계속할까요?' : undefined)} data-testid="issue-code">
                {d.class.joinCode ? '코드 재발급' : '코드 발급'}
              </button>
              <button disabled={busy || !d.class.joinCode} onClick={() => act('closeCode', {}, '접속을 종료하면 코드가 없어지고 지금 접속한 학생들도 모두 나가게 돼요. 기록은 남아요. 계속할까요?')}>
                접속 종료
              </button>
            </div>
            <p className="small">코드는 입장에만 쓰여요. 코드로 다른 학생의 기록을 볼 수는 없어요.</p>
          </section>

          <section className="sheet">
            <div className="sheet-head">
              <h2 className="with-icon">
                <Users aria-hidden /> 접속 현황
              </h2>
              <span className="small">
                최근 접속 {recentCount} / {d.students.length}명
              </span>
            </div>
            {d.students.length === 0 ? (
              <p>아직 입장한 학생이 없어요.</p>
            ) : (
              <table data-testid="students">
                <thead>
                  <tr>
                    <th>별칭</th>
                    <th>상태</th>
                    <th className="num">마지막 신호</th>
                  </tr>
                </thead>
                <tbody>
                  {d.students.map((s) => (
                    <tr key={s.id}>
                      <td>{s.alias}</td>
                      <td>
                        <span className={`presence ${s.recent && !s.revoked ? 'on' : ''}`}>
                          <span className="pip" aria-hidden />
                          {s.revoked ? '접속 종료됨' : s.recent ? '최근 접속' : '최근 신호 없음'}
                        </span>
                      </td>
                      <td className="num">{ago(d.serverNow, s.lastSeenAt)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
            <p className="small">‘최근 접속’은 {d.presenceWindowSec}초 안에 신호가 있었던 학생이에요. 실시간 연결 상태를 보장하지는 않아요.</p>
          </section>
        </div>

        <div>
          <section className="sheet">
            <div className="sheet-head">
              <h2>미션</h2>
            </div>
            {active && (
              <div className="mission-live" data-testid="active-mission">
                <p className="live-tag">
                  <Radio aria-hidden /> 진행 중 · {diffLabel(active.difficulty)} · {active.timeLimitSec ? `${active.timeLimitSec}초` : '시간 제한 없음'}
                </p>
                <div className="row">
                  <MaskGrid dir="back" target={active.target.back} title="뒤 게이트" compact />
                  <MaskGrid dir="left" target={active.target.left} title="왼쪽 게이트" compact />
                </div>
                <div className="form-grid" style={{ marginTop: '0.6rem' }}>
                  <label className="check">
                    <input type="checkbox" checked={active.showHint} onChange={(e) => act('setHint', { showHint: e.target.checked })} /> 학생에게 내 모양 힌트 보이기
                  </label>
                  <button className="danger" disabled={busy} onClick={() => act('closeMission', {}, '미션을 종료할까요? 아직 제출하지 않은 도전은 시간 초과로 기록돼요.')} data-testid="close-mission">
                    <CircleStop aria-hidden /> 미션 종료
                  </button>
                </div>
              </div>
            )}
            <h3>{active ? '새 미션으로 바꾸기' : '새 미션 배포'}</h3>
            <div className="form-grid">
              <label>
                난이도
                <select
                  value={difficulty}
                  onChange={(e) => {
                    const v = e.target.value as DifficultyId
                    setDifficulty(v)
                    setHint(DIFFICULTIES[v].defaultHint)
                  }}
                  data-testid="difficulty"
                >
                  {DIFFICULTY_IDS.map((id) => (
                    <option key={id} value={id}>
                      {DIFFICULTIES[id].label} ({DIFFICULTIES[id].size.w}×{DIFFICULTIES[id].size.h}×{DIFFICULTIES[id].size.d})
                    </option>
                  ))}
                </select>
              </label>
              <label>
                제한 시간(초)
                <input
                  type="number"
                  min={MIN_TIME_LIMIT_SEC}
                  max={MAX_TIME_LIMIT_SEC}
                  value={limit}
                  disabled={noLimit}
                  onChange={(e) => setLimit(Number(e.target.value))}
                  style={{ width: 110 }}
                  data-testid="time-limit"
                />
              </label>
              <label className="check">
                <input type="checkbox" checked={noLimit} onChange={(e) => setNoLimit(e.target.checked)} /> 시간 제한 없음
              </label>
              <label className="check">
                <input type="checkbox" checked={hint} onChange={(e) => setHint(e.target.checked)} /> 내 모양 힌트
              </label>
            </div>
            <button
              className="primary"
              style={{ marginTop: '0.8rem' }}
              disabled={busy}
              onClick={() =>
                act(
                  'publishMission',
                  { difficulty, timeLimitSec: noLimit ? null : limit, showHint: hint },
                  active ? '진행 중인 미션을 끝내고 새 미션을 시작할까요?' : undefined,
                )
              }
              data-testid="publish"
            >
              <Play aria-hidden /> 학급 전체에 같은 문제로 시작
            </button>
          </section>

          <section className="sheet">
            <div className="sheet-head">
              <h2>결과</h2>
              <div className="row">
                <select value={missionFilter} onChange={(e) => setMissionFilter(e.target.value)} aria-label="미션 선택">
                  <option value="all">전체 미션</option>
                  {d.missions.map((m) => (
                    <option key={m.id} value={m.id}>
                      미션 {missionNo.get(m.id)} ({diffLabel(m.difficulty)}){m.status === 'active' ? ' · 진행 중' : ''}
                    </option>
                  ))}
                </select>
                <button onClick={downloadCsv} disabled={!d.results.length} data-testid="csv">
                  <Download aria-hidden /> CSV
                </button>
              </div>
            </div>
            <div className="table-scroll">
              <table data-testid="results">
                <thead>
                  <tr>
                    <th>별칭</th>
                    <th className="num">도전</th>
                    <th className="num">성공</th>
                    <th className="num">성공률</th>
                    <th className="num">최고 기록(초)</th>
                  </tr>
                </thead>
                <tbody>
                  {perStudent.map(({ s, attempts, successes, best, inProgress }) => {
                    const rate = attempts ? Math.round((successes / attempts) * 100) : null
                    return (
                      <tr key={s.id}>
                        <td>{s.alias}</td>
                        <td className="num">
                          {attempts}
                          {inProgress ? ' (진행 중)' : ''}
                        </td>
                        <td className="num">{successes}</td>
                        <td className="num">
                          {rate === null ? (
                            '-'
                          ) : (
                            <span className="rate">
                              {rate}%
                              <i aria-hidden>
                                <b style={{ width: `${rate}%` }} />
                              </i>
                            </span>
                          )}
                        </td>
                        <td className="num">{sec(best)}</td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
            <p className="small">풀이 시간은 서버가 기록한 시작~제출 시각으로 계산해요. 시간 초과·미제출은 실패로 셉니다.</p>
          </section>

          <section className="sheet">
            <h2>학급 삭제</h2>
            <p className="small">학급을 삭제하면 미션, 학생 별칭·세션, 모든 결과가 즉시 함께 삭제돼요. 되돌릴 수 없어요.</p>
            <button
              className="danger"
              onClick={async () => {
                if (!confirm(`'${d.class.name}' 학급과 모든 기록을 삭제할까요?`)) return
                try {
                  await api.call('deleteClass', { classId })
                  onBack()
                } catch (e) {
                  setError(e instanceof Error ? e.message : '삭제하지 못했어요.')
                }
              }}
              data-testid="delete-class"
            >
              <Trash2 aria-hidden /> 학급 삭제
            </button>
          </section>
        </div>
      </div>
    </Console>
  )
}
