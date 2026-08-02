const { createClient } = require('@supabase/supabase-js');

const supabaseUrl = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
const supabaseAnonKey = process.env.SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY;
const supabaseServiceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!supabaseUrl || !supabaseAnonKey) {
  console.warn('⚠️  Supabase URL or Anon Key missing in environment. Ensure .env is populated.');
}

// Client for user-scoped authenticated operations
const supabase = createClient(supabaseUrl || 'https://placeholder.supabase.co', supabaseAnonKey || 'placeholder', {
  auth: { persistSession: false },
});

// Admin Client with Service Role Key for privileged server operations
const supabaseAdmin = supabaseServiceRoleKey
  ? createClient(supabaseUrl, supabaseServiceRoleKey, { auth: { persistSession: false } })
  : supabase;

/**
 * Converts a given username, phone number, or code into internal Supabase email format.
 * Example: 9876543210 -> 9876543210@vendors.local
 * Example: admin01 -> admin01@vendors.local
 */
const toSupabaseEmail = (input) => {
  if (!input) return '';
  const clean = input.trim().toLowerCase();
  if (clean.includes('@')) return clean;
  return `${clean}@vendors.local`;
};

module.exports = {
  supabase,
  supabaseAdmin,
  toSupabaseEmail,
};
