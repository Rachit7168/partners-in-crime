import { createClient, type SupabaseClient } from '@supabase/supabase-js'

/**
 * The anon key is the publishable client key. Access control is Row Level Security,
 * not secrecy of this key. Never put the service-role key in the app.
 * Both values must be set or the app stays in Demo Mode.
 */
const url = import.meta.env.VITE_SUPABASE_URL?.trim()
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY?.trim()

export const supabaseConfigured = Boolean(url && anonKey)

export const supabase: SupabaseClient | null = supabaseConfigured
  ? createClient(url as string, anonKey as string, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
      },
    })
  : null
