import { createClient } from '@supabase/supabase-js';

// Public publishable credentials protected 100% by PostgreSQL RLS + SECURITY DEFINER RPCs.
// Overridable via Vite env vars (.env.local / GitHub Actions Secrets).
const SUPABASE_URL =
  import.meta.env.VITE_SUPABASE_URL || 'https://lwiscmzieagynquvarlb.supabase.co';

const SUPABASE_PUBLISHABLE_KEY =
  import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY ||
  import.meta.env.VITE_SUPABASE_ANON_KEY ||
  'sb_publishable_aE3zFkpfPnrUGWTqRVNDjw_Ce53Fwxe';

export const isCloudConfigured = Boolean(SUPABASE_URL && SUPABASE_PUBLISHABLE_KEY);

export const supabase = isCloudConfigured
  ? createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
        storageKey: 'baroid_wh_auth_v1'
      },
      realtime: {
        params: {
          eventsPerSecond: 10
        }
      }
    })
  : null;

/**
 * Normaliza login con correo real o legajo corto (ej. H316347 -> h316347@baroid-ops.local)
 * para registro y acceso ultra-simple en campo.
 */
export const normalizeAuthEmail = (identifier) => {
  const clean = String(identifier || '').trim().toLowerCase();
  if (!clean) return '';
  if (clean.includes('@')) return clean;
  const safeUser = clean.replace(/[^a-z0-9._-]/g, '');
  return safeUser ? `${safeUser}@baroid-ops.local` : '';
};

export const extractEmployeeId = (identifier) => {
  const clean = String(identifier || '').trim();
  if (!clean || clean.includes('@')) return null;
  return clean.toUpperCase().replace(/[^A-Z0-9_-]/g, '');
};
