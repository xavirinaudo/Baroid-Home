import { supabase } from './supabaseClient';
import { INITIAL_DATA_REFINED } from '../data/initialData';

const CACHE_KEY = 'baroid_hub_cloud_catalog_v1';

const isNetworkErr = (err) => {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return true;
  const msg = String(err?.message || err || '').toLowerCase();
  return (
    msg.includes('failed to fetch') ||
    msg.includes('networkerror') ||
    msg.includes('network request failed')
  );
};

// ============================================================================
// URL VALIDATION, NORMALIZATION & DUPLICATE DETECTION (Anti-Error Shield)
// ============================================================================
export const validateAndNormalizeLinkUrl = (rawInput, lang = 'es') => {
  const isEn = lang === 'en';
  let clean = String(rawInput || '').replace(/[\r\n\t]+/g, '').trim();
  if (!clean) {
    return {
      ok: false,
      error: isEn ? 'Please enter a valid web URL.' : 'Ingresá una dirección web (URL) válida.'
    };
  }

  // Block dangerous protocols & local PC paths that nobody else can open
  if (/^(javascript|data|vbscript|blob):/i.test(clean)) {
    return {
      ok: false,
      error: isEn ? 'Invalid or unsafe URL protocol.' : 'Protocolo de URL no permitido por seguridad.'
    };
  }
  if (/^(file:\/\/|[a-zA-Z]:\\|\\\\)/i.test(clean)) {
    return {
      ok: false,
      error: isEn
        ? 'Local PC paths (C:\\... or file://) cannot be opened by other users. Paste a web link (https://...).'
        : 'Las rutas locales de PC (C:\\... o file://) no le abren al resto del equipo. Pegá un enlace web (https://...).'
    };
  }

  // Allow existing bundled PDF documents
  if (/^documents\//i.test(clean)) {
    return { ok: true, normalizedUrl: clean, isPersonalShareWarning: false };
  }

  // Auto-prepend https:// when omitted
  if (!/^https?:\/\//i.test(clean)) {
    clean = `https://${clean}`;
  }

  try {
    const parsed = new URL(clean);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return {
        ok: false,
        error: isEn ? 'Only http:// or https:// links are supported.' : 'Solo se admiten enlaces http:// o https://.'
      };
    }
    if (!parsed.hostname || !parsed.hostname.includes('.')) {
      return {
        ok: false,
        error: isEn ? 'Enter a complete web domain (e.g. https://...).' : 'Ingresá un dominio web completo (ej. https://...).'
      };
    }

    const host = parsed.hostname.toLowerCase();
    const isPersonalShareWarning =
      host.includes('-my.sharepoint.com') ||
      host === '1drv.ms' ||
      host.includes('drive.google.com');

    return { ok: true, normalizedUrl: parsed.href, isPersonalShareWarning };
  } catch (e) {
    return {
      ok: false,
      error: isEn ? 'Invalid URL format. Check for spaces or typos.' : 'Formato de URL inválido. Verificá espacios o caracteres.'
    };
  }
};

const normalizeUrlForDup = (u) =>
  String(u || '')
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, '')
    .replace(/\/+$/, '');

export const findDuplicateLink = (sectors = [], rawUrl = '', rawName = '', excludeLinkId = null) => {
  const normUrl = normalizeUrlForDup(rawUrl);
  const normName = String(rawName || '').trim().toLowerCase();
  if (!normUrl && !normName) return null;

  for (const sec of sectors) {
    for (const sub of sec.subsectors || []) {
      for (const lnk of sub.links || []) {
        if (excludeLinkId && lnk.id === excludeLinkId) continue;
        if (normUrl && normalizeUrlForDup(lnk.url) === normUrl) {
          return {
            matchType: 'url',
            sectorId: sec.id,
            sectorName: sec.name_es || sec.name,
            subsectorName: sub.name_es || sub.name,
            link: lnk
          };
        }
        if (normName && normName.length >= 4 && String(lnk.name_es || lnk.name || '').trim().toLowerCase() === normName) {
          return {
            matchType: 'name',
            sectorId: sec.id,
            sectorName: sec.name_es || sec.name,
            subsectorName: sub.name_es || sub.name,
            link: lnk
          };
        }
      }
    }
  }
  return null;
};

// ============================================================================
// TREE BUILDER + OFFLINE CACHE
// ============================================================================
export const buildSeedFallbackTree = () =>
  INITIAL_DATA_REFINED.map((sec, sIdx) => ({
    id: sec.id,
    name: sec.name,
    name_es: sec.name,
    name_en: null,
    icon: sec.icon || 'folder',
    color: sec.color || '#CC0000',
    sort_order: (sIdx + 1) * 10,
    is_official: true,
    subsectors: (sec.subsectors || []).map((sub, subIdx) => ({
      id: sub.id,
      sector_id: sec.id,
      name: sub.name,
      name_es: sub.name,
      name_en: null,
      layout: sub.layout || 'cards',
      sort_order: (subIdx + 1) * 10,
      is_official: true,
      links: (sub.links || []).map((l, lIdx) => ({
        id: l.id,
        subsector_id: sub.id,
        name: l.name,
        name_es: l.name,
        name_en: null,
        url: l.url,
        description: '',
        is_official: true,
        health_status: 'ok',
        broken_report_note: null,
        broken_reported_by_name: null,
        sort_order: (lIdx + 1) * 10,
        created_at: null,
        updated_at: null,
        created_by_name: null,
        updated_by_name: null
      }))
    }))
  }));

export const loadCachedHubCatalog = () => {
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed?.sectors) && parsed.sectors.length > 0) {
      return parsed.sectors;
    }
  } catch (e) {}
  return null;
};

const saveCachedHubCatalog = (sectors) => {
  try {
    if (Array.isArray(sectors) && sectors.length > 0) {
      localStorage.setItem(CACHE_KEY, JSON.stringify({ sectors, cachedAt: new Date().toISOString() }));
    }
  } catch (e) {}
};

const assembleCatalogTree = (sectorsRows = [], subsectorsRows = [], linksRows = []) => {
  const linksBySub = new Map();
  linksRows.forEach((l) => {
    if (l.archived_at) return;
    if (!linksBySub.has(l.subsector_id)) linksBySub.set(l.subsector_id, []);
    linksBySub.get(l.subsector_id).push({
      ...l,
      name: l.name_es
    });
  });
  linksBySub.forEach((arr) =>
    arr.sort((a, b) => (a.sort_order - b.sort_order) || String(a.created_at || '').localeCompare(String(b.created_at || '')))
  );

  const subsBySec = new Map();
  subsectorsRows.forEach((sub) => {
    if (sub.archived_at) return;
    if (!subsBySec.has(sub.sector_id)) subsBySec.set(sub.sector_id, []);
    subsBySec.get(sub.sector_id).push({
      ...sub,
      name: sub.name_es,
      links: linksBySub.get(sub.id) || []
    });
  });
  subsBySec.forEach((arr) =>
    arr.sort((a, b) => (a.sort_order - b.sort_order) || String(a.created_at || '').localeCompare(String(b.created_at || '')))
  );

  return sectorsRows
    .filter((s) => !s.archived_at)
    .sort((a, b) => (a.sort_order - b.sort_order) || String(a.created_at || '').localeCompare(String(b.created_at || '')))
    .map((s) => ({
      ...s,
      name: s.name_es,
      subsectors: subsBySec.get(s.id) || []
    }));
};

/**
 * Descarga el catálogo global compartido desde Supabase (funciona anónimo y autenticado).
 * Ante falta de señal o firewall corporativo, devuelve el caché local sin pantalla vacía.
 */
export const fetchHubCatalog = async () => {
  if (!supabase || (typeof navigator !== 'undefined' && navigator.onLine === false)) {
    return {
      sectors: loadCachedHubCatalog() || buildSeedFallbackTree(),
      source: 'cache'
    };
  }

  try {
    const [secRes, subRes, lnkRes] = await Promise.all([
      supabase
        .from('hub_sectors')
        .select('id, name_es, name_en, icon, color, sort_order, is_official, archived_at, created_by_name, updated_by_name, created_at, updated_at')
        .is('archived_at', null)
        .order('sort_order', { ascending: true }),
      supabase
        .from('hub_subsectors')
        .select('id, sector_id, name_es, name_en, layout, sort_order, is_official, archived_at, created_by_name, updated_by_name, created_at, updated_at')
        .is('archived_at', null)
        .order('sort_order', { ascending: true }),
      supabase
        .from('hub_links')
        .select('id, subsector_id, name_es, name_en, url, description, is_official, health_status, broken_report_note, broken_reported_by_name, broken_reported_at, sort_order, archived_at, created_by, created_by_name, updated_by, updated_by_name, created_at, updated_at')
        .is('archived_at', null)
        .order('sort_order', { ascending: true })
    ]);

    if (secRes.error) throw secRes.error;
    if (subRes.error) throw subRes.error;
    if (lnkRes.error) throw lnkRes.error;

    const tree = assembleCatalogTree(secRes.data || [], subRes.data || [], lnkRes.data || []);
    if (tree.length > 0) {
      saveCachedHubCatalog(tree);
      return { sectors: tree, source: 'cloud' };
    }
    return { sectors: loadCachedHubCatalog() || buildSeedFallbackTree(), source: 'fallback' };
  } catch (err) {
    if (isNetworkErr(err)) {
      return {
        sectors: loadCachedHubCatalog() || buildSeedFallbackTree(),
        source: 'offline_cache'
      };
    }
    console.warn('Hub catalog cloud fetch warning:', err);
    return {
      sectors: loadCachedHubCatalog() || buildSeedFallbackTree(),
      source: 'fallback'
    };
  }
};

/**
 * Suscripción Realtime global a cambios en sectores, subsectores y enlaces.
 */
export const subscribeHubCatalog = (onChange) => {
  if (!supabase) return () => {};

  const ch = supabase
    .channel('baroid_hub_links_realtime_v1')
    .on('postgres_changes', { event: '*', schema: 'public', table: 'hub_links' }, (payload) => {
      if (typeof onChange === 'function') onChange({ table: 'hub_links', eventType: payload.eventType, newRow: payload.new, oldRow: payload.old });
    })
    .on('postgres_changes', { event: '*', schema: 'public', table: 'hub_subsectors' }, (payload) => {
      if (typeof onChange === 'function') onChange({ table: 'hub_subsectors', eventType: payload.eventType, newRow: payload.new, oldRow: payload.old });
    })
    .on('postgres_changes', { event: '*', schema: 'public', table: 'hub_sectors' }, (payload) => {
      if (typeof onChange === 'function') onChange({ table: 'hub_sectors', eventType: payload.eventType, newRow: payload.new, oldRow: payload.old });
    })
    .subscribe();

  return () => {
    try {
      supabase.removeChannel(ch);
    } catch (e) {}
  };
};

// ============================================================================
// COLLABORATIVE MUTATIONS (Authenticated — Auto-Audited via Postgres Trigger)
// ============================================================================
const assertAuthenticated = async () => {
  if (!supabase) throw new Error('Cloud not configured');
  const { data } = await supabase.auth.getSession();
  if (!data?.session?.user) {
    const err = new Error('AUTH_REQUIRED');
    err.code = 'AUTH_REQUIRED';
    throw err;
  }
  return data.session.user;
};

export const createHubLink = async ({ subsectorId, nameEs, nameEn = null, url, description = '' }) => {
  await assertAuthenticated();
  const id = `l_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  const { data, error } = await supabase
    .from('hub_links')
    .insert({
      id,
      subsector_id: subsectorId,
      name_es: String(nameEs || '').trim(),
      name_en: nameEn && String(nameEn).trim() ? String(nameEn).trim() : null,
      url: String(url || '').trim(),
      description: description && String(description).trim() ? String(description).trim() : null,
      is_official: false,
      health_status: 'ok',
      sort_order: 500
    })
    .select()
    .single();
  if (error) throw error;
  return data;
};

export const updateHubLink = async ({ id, subsectorId, nameEs, nameEn, url, description }) => {
  await assertAuthenticated();
  const patch = {
    name_es: String(nameEs || '').trim(),
    url: String(url || '').trim(),
    health_status: 'ok' // Al actualizar el enlace, limpia cualquier alerta de link roto
  };
  if (subsectorId) patch.subsector_id = subsectorId;
  if (nameEn !== undefined) patch.name_en = nameEn && String(nameEn).trim() ? String(nameEn).trim() : null;
  if (description !== undefined) patch.description = description && String(description).trim() ? String(description).trim() : null;

  const { data, error } = await supabase
    .from('hub_links')
    .update(patch)
    .eq('id', id)
    .select()
    .single();
  if (error) throw error;
  return data;
};

export const archiveHubLink = async (id) => {
  await assertAuthenticated();
  const { data, error } = await supabase
    .from('hub_links')
    .update({ archived_at: new Date().toISOString() })
    .eq('id', id)
    .select()
    .single();
  if (error) throw error;
  return data;
};

export const restoreHubLink = async (id) => {
  await assertAuthenticated();
  const { data, error } = await supabase
    .from('hub_links')
    .update({ archived_at: null })
    .eq('id', id)
    .select()
    .single();
  if (error) throw error;
  return data;
};

export const reportHubLinkBroken = async (id, note = '') => {
  await assertAuthenticated();
  const { data, error } = await supabase
    .from('hub_links')
    .update({
      health_status: 'broken_reported',
      broken_report_note: String(note || '').trim() || null
    })
    .eq('id', id)
    .select()
    .single();
  if (error) throw error;
  return data;
};

export const createHubSector = async ({ nameEs, nameEn = null, icon = 'folder', color = '#CC0000' }) => {
  await assertAuthenticated();
  const id = `sec_${Date.now()}`;
  const { data, error } = await supabase
    .from('hub_sectors')
    .insert({
      id,
      name_es: String(nameEs || '').trim(),
      name_en: nameEn && String(nameEn).trim() ? String(nameEn).trim() : null,
      icon: icon || 'folder',
      color: color || '#CC0000',
      sort_order: 200,
      is_official: false
    })
    .select()
    .single();
  if (error) throw error;
  return data;
};

export const updateHubSector = async ({ id, nameEs, nameEn, icon }) => {
  await assertAuthenticated();
  const patch = { name_es: String(nameEs || '').trim() };
  if (nameEn !== undefined) patch.name_en = nameEn && String(nameEn).trim() ? String(nameEn).trim() : null;
  if (icon) patch.icon = icon;
  const { data, error } = await supabase
    .from('hub_sectors')
    .update(patch)
    .eq('id', id)
    .select()
    .single();
  if (error) throw error;
  return data;
};

export const archiveHubSector = async (id) => {
  await assertAuthenticated();
  const { data, error } = await supabase
    .from('hub_sectors')
    .update({ archived_at: new Date().toISOString() })
    .eq('id', id)
    .select()
    .single();
  if (error) throw error;
  return data;
};

export const restoreHubSector = async (id) => {
  await assertAuthenticated();
  const { data, error } = await supabase
    .from('hub_sectors')
    .update({ archived_at: null })
    .eq('id', id)
    .select()
    .single();
  if (error) throw error;
  return data;
};

export const createHubSubsector = async ({ sectorId, nameEs, nameEn = null, layout = 'cards' }) => {
  await assertAuthenticated();
  const id = `sub_${Date.now()}`;
  const { data, error } = await supabase
    .from('hub_subsectors')
    .insert({
      id,
      sector_id: sectorId,
      name_es: String(nameEs || '').trim(),
      name_en: nameEn && String(nameEn).trim() ? String(nameEn).trim() : null,
      layout: layout === 'list' ? 'list' : 'cards',
      sort_order: 200,
      is_official: false
    })
    .select()
    .single();
  if (error) throw error;
  return data;
};

export const updateHubSubsector = async ({ id, nameEs, nameEn }) => {
  await assertAuthenticated();
  const patch = { name_es: String(nameEs || '').trim() };
  if (nameEn !== undefined) patch.name_en = nameEn && String(nameEn).trim() ? String(nameEn).trim() : null;
  const { data, error } = await supabase
    .from('hub_subsectors')
    .update(patch)
    .eq('id', id)
    .select()
    .single();
  if (error) throw error;
  return data;
};

export const archiveHubSubsector = async (id) => {
  await assertAuthenticated();
  const { data, error } = await supabase
    .from('hub_subsectors')
    .update({ archived_at: new Date().toISOString() })
    .eq('id', id)
    .select()
    .single();
  if (error) throw error;
  return data;
};

export const restoreHubSubsector = async (id) => {
  await assertAuthenticated();
  const { data, error } = await supabase
    .from('hub_subsectors')
    .update({ archived_at: null })
    .eq('id', id)
    .select()
    .single();
  if (error) throw error;
  return data;
};

// ============================================================================
// AUDIT HISTORY, TRASH & 1-CLICK ROLLBACK
// ============================================================================
export const fetchHubAuditAndTrash = async (limit = 40) => {
  await assertAuthenticated();
  const [auditRes, archLinksRes, archSubsRes, archSecsRes] = await Promise.all([
    supabase
      .from('hub_link_audit')
      .select('id, entity_type, entity_id, action, actor_id, actor_name, before_data, after_data, created_at')
      .order('created_at', { ascending: false })
      .limit(limit),
    supabase
      .from('hub_links')
      .select('id, subsector_id, name_es, name_en, url, description, archived_at, updated_by_name')
      .not('archived_at', 'is', null)
      .order('archived_at', { ascending: false })
      .limit(50),
    supabase
      .from('hub_subsectors')
      .select('id, sector_id, name_es, name_en, archived_at, updated_by_name')
      .not('archived_at', 'is', null)
      .order('archived_at', { ascending: false })
      .limit(30),
    supabase
      .from('hub_sectors')
      .select('id, name_es, name_en, icon, archived_at, updated_by_name')
      .not('archived_at', 'is', null)
      .order('archived_at', { ascending: false })
      .limit(20)
  ]);

  if (auditRes.error) throw auditRes.error;

  return {
    auditLogs: auditRes.data || [],
    archivedLinks: archLinksRes.data || [],
    archivedSubsectors: archSubsRes.data || [],
    archivedSectors: archSecsRes.data || []
  };
};

export const rollbackLinkFromAudit = async (auditRow) => {
  await assertAuthenticated();
  if (!auditRow || auditRow.entity_type !== 'link' || !auditRow.before_data) {
    throw new Error('No previous version available to restore.');
  }
  const prev = auditRow.before_data;
  const { data, error } = await supabase
    .from('hub_links')
    .update({
      subsector_id: prev.subsector_id,
      name_es: prev.name_es,
      name_en: prev.name_en ?? null,
      url: prev.url,
      description: prev.description ?? null,
      archived_at: null,
      health_status: 'ok'
    })
    .eq('id', auditRow.entity_id)
    .select()
    .single();
  if (error) throw error;
  return data;
};
