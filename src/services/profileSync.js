import { supabase } from './supabaseClient';

const DIRTY_KEY = 'baroid_profile_sync_dirty_v1';
const DIRTY_USER_KEY = 'baroid_profile_sync_dirty_user_v1';
const OWNER_KEY = 'baroid_profile_sync_owner_v1';
const LAST_SYNC_KEY = 'baroid_profile_sync_at_v1';

export const getProfileSyncOwner = () => {
  try {
    return localStorage.getItem(OWNER_KEY) || null;
  } catch (e) {
    return null;
  }
};

export const setProfileSyncOwner = (userId) => {
  try {
    if (userId) localStorage.setItem(OWNER_KEY, String(userId));
    else localStorage.removeItem(OWNER_KEY);
  } catch (e) {}
};

export const markProfileSyncDirty = (isDirty, userId = null) => {
  try {
    if (isDirty) {
      localStorage.setItem(DIRTY_KEY, '1');
      if (userId) localStorage.setItem(DIRTY_USER_KEY, String(userId));
    } else {
      localStorage.removeItem(DIRTY_KEY);
      localStorage.removeItem(DIRTY_USER_KEY);
    }
  } catch (e) {}
};

export const isProfileSyncDirty = (userId = null) => {
  try {
    if (localStorage.getItem(DIRTY_KEY) !== '1') return false;
    if (!userId) return true;
    const dirtyUser = localStorage.getItem(DIRTY_USER_KEY);
    return !dirtyUser || dirtyUser === String(userId);
  } catch (e) {
    return false;
  }
};

export const getLastProfileSyncAt = () => {
  try {
    return localStorage.getItem(LAST_SYNC_KEY) || null;
  } catch (e) {
    return null;
  }
};

const isNetworkErr = (err) => {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return true;
  const msg = String(err?.message || err || '').toLowerCase();
  return msg.includes('failed to fetch') || msg.includes('networkerror') || msg.includes('network request failed');
};

/**
 * Lee las preferencias del usuario autenticado desde Supabase.
 * Devuelve null si todavía no existe fila o si no hay conexión.
 */
export const fetchUserPreferences = async (userId) => {
  if (!supabase || !userId) return null;
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return null;

  const { data, error } = await supabase
    .from('user_preferences')
    .select('user_id, notes, fav_calculators, pad_recipes, shortcuts_data, ui_prefs, updated_at')
    .eq('user_id', userId)
    .maybeSingle();

  if (error) {
    if (isNetworkErr(error)) return null;
    throw error;
  }
  return data || null;
};

/**
 * Guarda/actualiza las preferencias del perfil del usuario en Supabase (upsert seguro).
 * Si no hay conexión, marca el estado local como pendiente para sincronizar al volver la señal.
 */
export const upsertUserPreferences = async (userId, payload) => {
  if (!supabase || !userId) return { status: 'SKIPPED' };
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    markProfileSyncDirty(true, userId);
    return { status: 'QUEUED_OFFLINE' };
  }

  try {
    const row = {
      user_id: userId,
      notes: typeof payload.notes === 'string' ? payload.notes : '',
      fav_calculators: Array.isArray(payload.fav_calculators) ? payload.fav_calculators : [],
      pad_recipes: Array.isArray(payload.pad_recipes) ? payload.pad_recipes : [],
      shortcuts_data: payload.shortcuts_data ?? null,
      ui_prefs: payload.ui_prefs || {}
    };

    const { data, error } = await supabase
      .from('user_preferences')
      .upsert(row, { onConflict: 'user_id' })
      .select('updated_at')
      .single();

    if (error) {
      if (isNetworkErr(error)) {
        markProfileSyncDirty(true, userId);
        return { status: 'QUEUED_OFFLINE' };
      }
      throw error;
    }

    markProfileSyncDirty(false, userId);
    setProfileSyncOwner(userId);
    const ts = data?.updated_at || new Date().toISOString();
    try { localStorage.setItem(LAST_SYNC_KEY, ts); } catch (e) {}
    return { status: 'SYNCED', updated_at: ts };
  } catch (err) {
    if (isNetworkErr(err)) {
      markProfileSyncDirty(true, userId);
      return { status: 'QUEUED_OFFLINE' };
    }
    console.warn('Profile sync upsert error:', err);
    return { status: 'ERROR', error: err };
  }
};

/**
 * Suscripción Realtime a cambios del perfil en otros dispositivos del mismo usuario.
 */
export const subscribeUserPreferences = (userId, onRemoteChange) => {
  if (!supabase || !userId) return () => {};

  const channel = supabase
    .channel(`user_prefs:${userId}`)
    .on(
      'postgres_changes',
      {
        event: '*',
        schema: 'public',
        table: 'user_preferences',
        filter: `user_id=eq.${userId}`
      },
      (payload) => {
        if (payload?.new && typeof onRemoteChange === 'function') {
          onRemoteChange(payload.new);
        }
      }
    )
    .subscribe();

  return () => {
    try {
      supabase.removeChannel(channel);
    } catch (e) {}
  };
};
