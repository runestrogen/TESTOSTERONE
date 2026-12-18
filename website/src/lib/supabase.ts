import { createClient } from '@supabase/supabase-js'

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL
const supabasePublishableKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY

// A top-level `throw` here is constant-folded when the public env vars are
// absent, and the bundler then deletes the rest of the application chunk.
// Report the missing config after module evaluation so the UI stays in the build.
if (!supabaseUrl || !supabasePublishableKey) {
  queueMicrotask(() => {
    throw new Error('Missing Supabase environment variables.')
  })
}

export const supabase = createClient(
  supabaseUrl || 'https://placeholder.invalid',
  supabasePublishableKey || 'placeholder',
)
