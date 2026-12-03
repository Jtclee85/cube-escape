import { createClient, type SupabaseClient } from '@supabase/supabase-js'

/**
 * 브라우저에는 공개(anon/publishable) 키만 둔다. service role 키는 절대 VITE_ 변수로 넣지 말 것.
 * 설정이 없으면 null → 교사 화면에서 '설정 필요'를 안내한다 (가짜 로그인 없음).
 */
const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
const key = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined

export const supabase: SupabaseClient | null =
  url && key
    ? createClient(url, key, {
        auth: { flowType: 'pkce', persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
      })
    : null
