import { supabase } from './supabaseClient';
import { stripAccents } from '../utils/smartSearch';

const TOP_USAGE_CACHE_KEY = 'baroid_hub_top_usage_cache_v1';
const recordedGapsSession = new Set();
const recordedUsageTimestamps = new Map();

export const getCurrentShiftBucket = () => {
  const h = new Date().getHours();
  return h >= 7 && h < 19 ? 'day' : 'night';
};

/**
 * Registra de forma anónima una búsqueda que devolvió 0 resultados (dedup por sesión).
 */
export const recordSearchGap = async (rawQuery) => {
  if (!supabase || (typeof navigator !== 'undefined' && navigator.onLine === false)) return;
  const norm = stripAccents(rawQuery);
  if (norm.length < 3 || norm.length > 100) return;
  if (recordedGapsSession.has(norm)) return;

  recordedGapsSession.add(norm);
  try {
    await supabase.rpc('record_hub_search_gap', {
      p_term_norm: norm,
      p_sample: String(rawQuery || '').trim().slice(0, 100),
      p_shift: getCurrentShiftBucket()
    });
  } catch (e) {
    // Nunca interrumpir al usuario por telemetría
  }
};

/**
 * Registra de forma anónima y agregada el uso de un link, calculadora o módulo
 * (con cooldown de 60s por recurso para evitar inflar contadores por doble clic).
 */
export const recordUsageHit = async (resourceType, resourceId, resourceLabel) => {
  if (!supabase || (typeof navigator !== 'undefined' && navigator.onLine === false)) return;
  if (!resourceType || !resourceId) return;

  const key = `${resourceType}:${resourceId}`;
  const now = Date.now();
  const last = recordedUsageTimestamps.get(key) || 0;
  if (now - last < 60000) return;
  recordedUsageTimestamps.set(key, now);

  try {
    await supabase.rpc('record_hub_usage_hit', {
      p_type: resourceType,
      p_id: String(resourceId),
      p_label: String(resourceLabel || resourceId).slice(0, 160),
      p_shift: getCurrentShiftBucket()
    });
  } catch (e) {
    // Silencioso
  }
};

/**
 * Lee los recursos más usados del equipo para la pantalla de Inicio (público + caché offline).
 */
export const fetchTopUsagePublic = async (limit = 12) => {
  const readCache = () => {
    try {
      const raw = localStorage.getItem(TOP_USAGE_CACHE_KEY);
      return raw ? JSON.parse(raw) : [];
    } catch (e) {
      return [];
    }
  };

  if (!supabase || (typeof navigator !== 'undefined' && navigator.onLine === false)) {
    return readCache();
  }

  try {
    const { data, error } = await supabase
      .from('hub_usage_stats')
      .select('resource_type, resource_id, resource_label, total_hits, day_hits, night_hits, last_used_at')
      .order('total_hits', { ascending: false })
      .limit(limit);
    if (error) throw error;
    const rows = data || [];
    try { localStorage.setItem(TOP_USAGE_CACHE_KEY, JSON.stringify(rows)); } catch (e) {}
    return rows;
  } catch (e) {
    return readCache();
  }
};

/**
 * Lee el Radar completo de Búsquedas Fallidas + Mapa de Calor Día/Noche (requiere sesión).
 */
export const fetchRadarAnalytics = async () => {
  if (!supabase) throw new Error('Cloud not configured');
  const [gapsRes, usageRes] = await Promise.all([
    supabase
      .from('hub_search_gaps')
      .select('term_normalized, sample_query, hit_count, day_hits, night_hits, status, resolved_link_id, resolved_by_name, resolved_at, first_seen_at, last_seen_at')
      .order('hit_count', { ascending: false })
      .order('last_seen_at', { ascending: false })
      .limit(60),
    supabase
      .from('hub_usage_stats')
      .select('resource_type, resource_id, resource_label, total_hits, day_hits, night_hits, last_used_at')
      .order('total_hits', { ascending: false })
      .limit(50)
  ]);

  if (gapsRes.error) throw gapsRes.error;
  if (usageRes.error) throw usageRes.error;

  const gaps = gapsRes.data || [];
  const usage = usageRes.data || [];

  return {
    openGaps: gaps.filter((g) => g.status === 'open'),
    resolvedGaps: gaps.filter((g) => g.status === 'resolved'),
    topLinks: usage.filter((u) => u.resource_type === 'link').slice(0, 12),
    topCalcs: usage.filter((u) => u.resource_type === 'calculator').slice(0, 10),
    topModules: usage.filter((u) => u.resource_type === 'module').slice(0, 8),
    allUsageIds: new Set(usage.filter((u) => u.resource_type === 'link').map((u) => u.resource_id))
  };
};

/**
 * Marca una búsqueda fallida como 'resolved' o 'dismissed'.
 */
export const updateSearchGapStatus = async (termNormalized, status, { resolvedLinkId = null, resolvedByName = null } = {}) => {
  if (!supabase || !termNormalized) return;
  const patch = {
    status,
    resolved_link_id: status === 'resolved' ? resolvedLinkId : null,
    resolved_by_name: resolvedByName || null,
    resolved_at: status === 'resolved' ? new Date().toISOString() : null
  };
  const { error } = await supabase
    .from('hub_search_gaps')
    .update(patch)
    .eq('term_normalized', termNormalized);
  if (error) throw error;
};
