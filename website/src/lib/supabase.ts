import { AuthError, createClient, type SupabaseClient } from '@supabase/supabase-js'

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL?.trim() ?? ''
const supabasePublishableKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY?.trim() ?? ''

function describeSupabaseConfig(): string | null {
  if (!supabaseUrl || !supabasePublishableKey) {
    return 'Supabase is not configured. Add VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY to website/.env.local, then restart the dev server.'
  }

  let parsed: URL

  try {
    parsed = new URL(supabaseUrl)
  } catch {
    return 'VITE_SUPABASE_URL is not a valid URL. Point it at the TESTOSTERONE Supabase project, then restart the dev server.'
  }

  const hostname = parsed.hostname

  if (
    hostname === 'placeholder.invalid' ||
    hostname.endsWith('.invalid') ||
    supabasePublishableKey === 'placeholder'
  ) {
    return 'Supabase is still using placeholder configuration. Local sign-in needs the real project URL and publishable key in website/.env.local.'
  }

  return null
}

export const supabaseConfigError = describeSupabaseConfig()

function rejectUnconfigured(): Promise<Response> {
  return Promise.reject(new Error(supabaseConfigError ?? 'Supabase is not configured.'))
}

function blockPlaceholderAuth(client: SupabaseClient) {
  client.auth.signInWithOAuth = async () => ({
    data: { provider: 'github', url: null },
    error: new AuthError(supabaseConfigError ?? 'Supabase is not configured.', 0),
  })
}

export const supabase: SupabaseClient = supabaseConfigError
  ? createClient('http://127.0.0.1:9', 'unconfigured', {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
        detectSessionInUrl: false,
      },
      global: { fetch: rejectUnconfigured },
    })
  : createClient(supabaseUrl, supabasePublishableKey)

if (supabaseConfigError) {
  blockPlaceholderAuth(supabase)
  queueMicrotask(() => {
    console.error(supabaseConfigError)
  })
}
