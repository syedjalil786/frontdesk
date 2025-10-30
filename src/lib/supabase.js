// src/lib/supabase.js
// Use the global Supabase client from CDN

const getSupabaseClient = () => {
  // Check if the global Supabase client is available from CDN
  if (window.__REAL_SUPABASE__) {
    return window.__REAL_SUPABASE__;
  }

  const supabaseUrl = import.meta.env.VITE_SUPABASE_URL || window.__APP_CONFIG__?.SUPABASE_URL;
  const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY || window.__APP_CONFIG__?.SUPABASE_ANON_KEY;

  if (!supabaseUrl || !supabaseAnonKey) {
    console.error('Missing Supabase configuration. Please check your environment variables.');
    
    // Return a mock client for development
    return {
      auth: {
        getSession: () => Promise.resolve({ data: { session: null }, error: null }),
        signOut: () => Promise.resolve({ error: null }),
        onAuthStateChange: () => ({ data: { subscription: { unsubscribe: () => {} } } })
      },
      from: () => ({
        select: () => ({
          eq: () => ({
            maybeSingle: () => Promise.resolve({ data: null, error: null })
          })
        }),
        upsert: () => Promise.resolve({ error: null })
      }),
      channel: () => ({
        on: () => ({
          subscribe: () => ({})
        })
      })
    };
  }

  // If we have URL and key but no global client, try to create one
  try {
    // This will only work if @supabase/supabase-js is available
    if (window.createClient) {
      return window.createClient(supabaseUrl, supabaseAnonKey, {
        auth: { persistSession: true, autoRefreshToken: true }
      });
    }
  } catch (error) {
    console.error('Failed to create Supabase client:', error);
  }

  // Fallback to mock client
  console.warn('Using mock Supabase client - real-time features disabled');
  return {
    auth: {
      getSession: () => Promise.resolve({ data: { session: null }, error: null }),
      signOut: () => Promise.resolve({ error: null }),
      onAuthStateChange: () => ({ data: { subscription: { unsubscribe: () => {} } } })
    },
    from: () => ({
      select: () => ({
        eq: () => ({
          maybeSingle: () => Promise.resolve({ data: null, error: null })
        })
      }),
      upsert: () => Promise.resolve({ error: null })
    }),
    channel: () => ({
      on: () => ({
        subscribe: () => ({})
      })
    })
  };
};

export const supabase = getSupabaseClient();