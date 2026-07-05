import { createClient } from '@supabase/supabase-js'

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL ?? ''
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? ''

function createNoopQuery() {
  const resolved = Promise.resolve({ data: null, error: null })

  const query = {
    select() {
      return query
    },
    eq() {
      return query
    },
    gte() {
      return query
    },
    order() {
      return query
    },
    maybeSingle() {
      return resolved
    },
    single() {
      return resolved
    },
    insert() {
      return resolved
    },
    update() {
      return query
    },
  }

  return query
}

function createNoopSupabaseClient() {
  return {
    auth: {
      getSession: async () => ({ data: { session: null }, error: null }),
      getUser: async () => ({ data: { user: null }, error: null }),
      signInWithPassword: async () => ({ data: { user: null, session: null }, error: new Error('Supabase env vars are not configured') }),
      signOut: async () => ({ error: null }),
    },
    from: () => createNoopQuery(),
  }
}

if (!supabaseUrl || !supabaseAnonKey) {
  console.warn('Missing NEXT_PUBLIC_SUPABASE_URL or NEXT_PUBLIC_SUPABASE_ANON_KEY')
}

export const supabase =
  supabaseUrl && supabaseAnonKey
    ? createClient(supabaseUrl, supabaseAnonKey, {
        auth: {
          autoRefreshToken: true,
          persistSession: true,
          detectSessionInUrl: true,
        },
      })
    : createNoopSupabaseClient()
