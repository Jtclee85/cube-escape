import { lazy, Suspense } from 'react'
import { usePath } from './lib/router'
import Home from './ui/Home'
import PrivacyPage from './ui/PrivacyPage'

const DemoPage = lazy(() => import('./demo/DemoPage'))
const StudentApp = lazy(() => import('./student/StudentApp'))
const TeacherApp = lazy(() => import('./teacher/TeacherApp'))

export default function App() {
  const path = usePath()
  let page
  if (path.startsWith('/demo')) page = <DemoPage />
  else if (path.startsWith('/join') || path.startsWith('/play')) page = <StudentApp />
  else if (path.startsWith('/teacher')) page = <TeacherApp />
  else if (path.startsWith('/privacy')) page = <PrivacyPage />
  else page = <Home />
  return <Suspense fallback={<div className="loading page">불러오는 중…</div>}>{page}</Suspense>
}
