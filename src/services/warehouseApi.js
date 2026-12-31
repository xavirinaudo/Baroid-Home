import { supabase, normalizeAuthEmail, extractEmployeeId, isValidAuthEmail, isLegajoIdentifier } from './supabaseClient';
import {
  saveWarehouseCache,
  loadWarehouseCache,
  enqueueOfflineMutation,
  listOutboxMutations,
  updateOutboxMutation,
  removeOutboxMutation,
  setSyncMeta,
  getSyncMeta,
  syncWarehouseToLegacyBridge
} from './offlineStore';
import { OFFICIAL_BAROID_CATALOG, normalizeProductName } from '../data/baroidProductCatalog';

const isNetworkError = (err) => {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return true;
  const msg = String(err?.message || err || '').toLowerCase();
  return (
    msg.includes('failed to fetch') ||
    msg.includes('networkerror') ||
    msg.includes('network request failed') ||
    msg.includes('fetch') && msg.includes('abort')
  );
};

export const generateRequestId = () => {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
};

// ============================================================================
// AUTHENTICATION (2-Step Simple Signup + Email/Legajo Login + Quick Switch)
// ============================================================================
export const signUpOperator = async ({ firstName, lastName, identifier, employeeId: explicitEmpId, password, company }) => {
  if (!supabase) throw new Error('Cloud not configured');
  const email = normalizeAuthEmail(identifier);
  const extractedEmp = extractEmployeeId(identifier);
  const cleanExplicitEmp = String(explicitEmpId || '').trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '');
  const employeeId = extractedEmp || cleanExplicitEmp || '';
  if (!email || (!isLegajoIdentifier(identifier) && !isValidAuthEmail(email))) {
    throw new Error('INVALID_EMAIL');
  }

  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      data: {
        first_name: String(firstName || '').trim(),
        last_name: String(lastName || '').trim(),
        employee_id: employeeId,
        company: String(company || 'Baroid / Halliburton').trim()
      }
    }
  });
  if (error) throw error;
  return data;
};

export const signInOperator = async ({ identifier, password }) => {
  if (!supabase) throw new Error('Cloud not configured');
  const email = normalizeAuthEmail(identifier);
  if (!email || (!isLegajoIdentifier(identifier) && !isValidAuthEmail(email))) {
    throw new Error('INVALID_EMAIL');
  }

  const { data, error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) throw error;
  return data;
};

export const signOutOperator = async () => {
  if (!supabase) return;
  await supabase.auth.signOut();
};

export const sendPasswordReset = async (email) => {
  if (!supabase) throw new Error('Cloud not configured');
  const { error } = await supabase.auth.resetPasswordForEmail(normalizeAuthEmail(email));
  if (error) throw error;
};

export const updateMyPassword = async (newPassword) => {
  if (!supabase) throw new Error('Cloud not configured');
  const timeoutPromise = new Promise((_, reject) =>
    setTimeout(() => reject(new Error('Tiempo de espera agotado al actualizar la contraseña. Reintentá en unos segundos.')), 15000)
  );
  const { data, error } = await Promise.race([
    supabase.auth.updateUser({ password: newPassword }),
    timeoutPromise
  ]);
  if (error) throw error;
  return data;
};

export const fetchMyProfile = async (userId) => {
  if (!supabase || !userId) return null;
  const cacheKey = `cached_profile_${userId}`;
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return (await getSyncMeta(cacheKey)) || null;
  }
  try {
    const { data, error } = await supabase
      .from('profiles')
      .select('id, first_name, last_name, employee_id, company, global_role, initials, avatar_color')
      .eq('id', userId)
      .maybeSingle();
    if (error) throw error;
    if (data) await setSyncMeta(cacheKey, data);
    return data;
  } catch (err) {
    if (isNetworkError(err)) {
      const cached = await getSyncMeta(cacheKey);
      if (cached) return cached;
    }
    throw err;
  }
};

// ============================================================================
// WAREHOUSE ACCESS & MANAGEMENT RPCs
// ============================================================================
export const fetchCommandCenterSummary = async (userId = null) => {
  if (!supabase) return { warehouses: [], product_matrix: [], total_in_transit: 0 };
  const cacheKey = userId ? `cached_command_center_summary_${userId}` : 'cached_command_center_summary';
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    const cached = await getSyncMeta(cacheKey);
    return cached ? { ...cached, fromCache: true } : { warehouses: [], product_matrix: [], total_in_transit: 0, fromCache: true };
  }
  try {
    const { data, error } = await supabase.rpc('get_command_center_summary');
    if (error) throw error;
    const summary = data || { warehouses: [], product_matrix: [], total_in_transit: 0 };
    await setSyncMeta(cacheKey, summary);
    return summary;
  } catch (err) {
    if (isNetworkError(err)) {
      const cached = await getSyncMeta(cacheKey);
      if (cached) return { ...cached, fromCache: true };
    }
    throw err;
  }
};

export const createWarehouseCloud = async ({
  code,
  name,
  warehouseType = 'rig',
  passcode = null,
  passcodeDefaultRole = 'viewer',
  sectors = [],
  metadata = {}
}) => {
  if (!supabase) throw new Error('Cloud not configured');
  const { data, error } = await supabase.rpc('create_warehouse_atomic', {
    p_code: code,
    p_name: name,
    p_warehouse_type: warehouseType,
    p_passcode: passcode || null,
    p_passcode_default_role: passcodeDefaultRole,
    p_sectors: sectors,
    p_metadata: metadata
  });
  if (error) throw error;
  return data;
};

export const joinWarehouseByPasscode = async ({ code, passcode }) => {
  if (!supabase) throw new Error('Cloud not configured');
  const { data, error } = await supabase.rpc('join_warehouse_by_passcode', {
    p_warehouse_code: code,
    p_passcode: passcode
  });
  if (error) throw error;
  return data;
};

export const fetchWarehouseMembers = async (warehouseId) => {
  if (!supabase || !warehouseId) return [];
  const { data, error } = await supabase.rpc('get_warehouse_members', {
    p_warehouse_id: warehouseId
  });
  if (error) throw error;
  return Array.isArray(data) ? data : [];
};

export const grantWarehouseAccess = async ({ warehouseId, identifier, role }) => {
  if (!supabase) throw new Error('Cloud not configured');
  const { data, error } = await supabase.rpc('grant_warehouse_access', {
    p_warehouse_id: warehouseId,
    p_identifier: identifier,
    p_role: role
  });
  if (error) throw error;
  return data;
};

export const revokeWarehouseAccess = async ({ warehouseId, targetUserId }) => {
  if (!supabase) throw new Error('Cloud not configured');
  const { error } = await supabase.rpc('revoke_warehouse_access', {
    p_warehouse_id: warehouseId,
    p_target_user_id: targetUserId
  });
  if (error) throw error;
};

export const updateWarehousePasscode = async ({ warehouseId, newPasscode, defaultRole, allowJoin }) => {
  if (!supabase) throw new Error('Cloud not configured');
  const { data, error } = await supabase.rpc('set_warehouse_passcode', {
    p_warehouse_id: warehouseId,
    p_new_passcode: newPasscode || null,
    p_default_role: defaultRole || 'viewer',
    p_allow_join: allowJoin !== false
  });
  if (error) throw error;
  return data;
};

// ============================================================================
// LOAD FULL WAREHOUSE (With IndexedDB Cache Fallback + Legacy Bridge Projection)
// ============================================================================
export const loadWarehouseFull = async (warehouseId) => {
  if (!supabase || !warehouseId) return null;

  try {
    const [whRes, secRes, palRes, catRes, trRes] = await Promise.all([
      supabase
        .from('warehouses')
        .select('id, code, name, warehouse_type, allow_passcode_join, passcode_default_role, shift_day_start_hour, metadata, updated_at')
        .eq('id', warehouseId)
        .single(),
      supabase
        .from('warehouse_sectors')
        .select('id, warehouse_id, legacy_key, name, sector_type, sort_order, layout_config, row_version, updated_at')
        .eq('warehouse_id', warehouseId)
        .eq('is_active', true)
        .order('sort_order', { ascending: true }),
      supabase
        .from('pallets')
        .select('id, warehouse_id, sector_id, zone, col_id, row_id, col_label, row_label, product_id, chemical_lot_id, product_name, lot_number, qty, nominal_qty, unit, package_details, unit_weight, status, expiry_date, remito_ref, notes, row_version, updated_at')
        .eq('warehouse_id', warehouseId)
        .in('status', ['full', 'partial']),
      supabase
        .from('product_catalog')
        .select('id, warehouse_id, sap_code, name, normalized_name, product_type, default_package, unit_weight, unit, wellsight_factor, nominal_pallet_qty, soft_max_pallet_qty, hard_max_pallet_qty, color_hex, is_official')
        .or(`warehouse_id.is.null,warehouse_id.eq.${warehouseId}`)
        .eq('is_active', true)
        .order('name', { ascending: true }),
      supabase
        .from('stock_transfers')
        .select('id, transfer_code, source_warehouse_id, target_warehouse_id, remito_number, carrier_info, status, notes, dispatched_by_name, dispatched_at, stock_transfer_items(id, product_id, chemical_lot_id, product_name, lot_number, dispatched_qty, received_qty, unit, unit_weight, package_details, expiry_date, condition_status)')
        .eq('target_warehouse_id', warehouseId)
        .eq('status', 'IN_TRANSIT')
        .order('dispatched_at', { ascending: false })
    ]);

    if (whRes.error) throw whRes.error;
    if (secRes.error) throw secRes.error;
    if (palRes.error) throw palRes.error;
    if (catRes.error) throw catRes.error;

    const bundle = {
      warehouse: whRes.data,
      sectors: secRes.data || [],
      pallets: palRes.data || [],
      catalog: catRes.data || [],
      incomingTransfers: trRes.data || [],
      fromCache: false,
      syncedAt: new Date().toISOString()
    };

    await saveWarehouseCache(warehouseId, bundle);
    syncWarehouseToLegacyBridge(bundle);
    return bundle;
  } catch (err) {
    if (isNetworkError(err)) {
      const cached = await loadWarehouseCache(warehouseId);
      if (cached) {
        return { ...cached, fromCache: true };
      }
    }
    throw err;
  }
};

// ============================================================================
// ATOMIC PALLET MUTATIONS (Online-First + Automatic Offline Queue Fallback)
// ============================================================================
export const executePalletMutation = async ({
  warehouseId,
  opType,
  expectedRowVersion = null,
  payload = {},
  label = '',
  tempPalletId = null,
  ownerUserId = null
}) => {
  const clientRequestId = generateRequestId();
  const enrichedPayload = {
    ...payload,
    client_created_at: new Date().toISOString()
  };
  const rpcArgs = {
    p_client_request_id: clientRequestId,
    p_warehouse_id: warehouseId,
    p_op_type: opType,
    p_expected_row_version: expectedRowVersion,
    p_payload: enrichedPayload
  };

  // Si opera sobre un pallet creado offline (ID temporal) o sin señal -> encolar en FIFO garantizado
  const touchesTempPallet =
    (typeof payload?.pallet_id === 'string' && payload.pallet_id.startsWith('tmp_')) ||
    (typeof payload?.target_pallet_id === 'string' && payload.target_pallet_id.startsWith('tmp_'));

  if (!supabase || touchesTempPallet || (typeof navigator !== 'undefined' && navigator.onLine === false)) {
    await enqueueOfflineMutation({
      client_request_id: clientRequestId,
      warehouse_id: warehouseId,
      owner_user_id: ownerUserId,
      rpc_name: 'mutate_pallet_atomic',
      args: rpcArgs,
      label: label || opType,
      temp_pallet_id: tempPalletId || null
    });
    return { status: 'QUEUED_OFFLINE', client_request_id: clientRequestId, temp_pallet_id: tempPalletId || null };
  }

  try {
    const { data, error } = await supabase.rpc('mutate_pallet_atomic', rpcArgs);
    if (error) throw error;
    return data;
  } catch (err) {
    if (isNetworkError(err)) {
      await enqueueOfflineMutation({
        client_request_id: clientRequestId,
        warehouse_id: warehouseId,
        owner_user_id: ownerUserId,
        rpc_name: 'mutate_pallet_atomic',
        args: rpcArgs,
        label: label || opType,
        temp_pallet_id: tempPalletId || null
      });
      return { status: 'QUEUED_OFFLINE', client_request_id: clientRequestId, temp_pallet_id: tempPalletId || null };
    }
    throw err;
  }
};

export const saveSectorLayoutCloud = async ({
  warehouseId,
  sectorId = null,
  legacyKey = null,
  name = null,
  sectorType = 'mixto',
  layoutConfig = {},
  relocations = [],
  deleteSector = false
}) => {
  if (!supabase) throw new Error('Cloud not configured');
  const { data, error } = await supabase.rpc('save_sector_layout_atomic', {
    p_warehouse_id: warehouseId,
    p_sector_id: sectorId,
    p_legacy_key: legacyKey,
    p_name: name,
    p_sector_type: sectorType,
    p_layout_config: layoutConfig,
    p_relocations: relocations,
    p_delete_sector: deleteSector
  });
  if (error) throw error;
  return data;
};

export const dispatchTransferCloud = async ({
  sourceWarehouseId,
  targetWarehouseId,
  remitoNumber,
  carrierInfo = '',
  notes = '',
  items = []
}) => {
  if (!supabase) throw new Error('Cloud not configured');
  const { data, error } = await supabase.rpc('dispatch_transfer_atomic', {
    p_client_request_id: generateRequestId(),
    p_source_warehouse_id: sourceWarehouseId,
    p_target_warehouse_id: targetWarehouseId,
    p_remito_number: remitoNumber || '',
    p_carrier_info: carrierInfo || null,
    p_notes: notes || null,
    p_items: items
  });
  if (error) throw error;
  return data;
};

export const confirmTransferReceiptCloud = async ({
  transferId,
  action = 'ACCEPT_ALL',
  placements = [],
  notes = ''
}) => {
  if (!supabase) throw new Error('Cloud not configured');
  const { data, error } = await supabase.rpc('confirm_transfer_receipt_atomic', {
    p_client_request_id: generateRequestId(),
    p_transfer_id: transferId,
    p_action: action,
    p_placements: placements,
    p_notes: notes || null
  });
  if (error) throw error;
  return data;
};

export const searchGlobalLotsCloud = async (query, limit = 120) => {
  if (!supabase) return { live_pallets: [], movements: [] };
  const { data, error } = await supabase.rpc('search_global_lot_traceability', {
    p_query: query,
    p_limit: limit
  });
  if (error) throw error;
  return data || { live_pallets: [], movements: [] };
};

export const fetchRecentMovements = async (warehouseId, limit = 50, beforeCursor = null) => {
  if (!supabase || !warehouseId) return [];
  let q = supabase
    .from('inventory_movements')
    .select('id, created_at, movement_type, product_name, lot_number, delta_qty, before_qty, after_qty, unit, from_slot, to_slot, well_name, remito_number, reason_code, notes, shift_date, shift_code, actor_name_snapshot')
    .eq('warehouse_id', warehouseId)
    .order('created_at', { ascending: false })
    .limit(limit);
  if (beforeCursor) q = q.lt('created_at', beforeCursor);
  const { data, error } = await q;
  if (error) throw error;
  return data || [];
};

export const createCustomProductCloud = async ({ warehouseId, name, productType, unit, unitWeight, defaultPackage, colorHex }) => {
  if (!supabase) throw new Error('Cloud not configured');
  const norm = normalizeProductName(name);
  const { data, error } = await supabase
    .from('product_catalog')
    .insert({
      warehouse_id: warehouseId,
      name: String(name).trim(),
      normalized_name: norm,
      product_type: productType || 'solido',
      default_package: defaultPackage || (unit === 'LT' ? 'Tambor 208 L' : 'Bolsa 25 kg'),
      unit_weight: Number(unitWeight) || 25,
      unit: unit || 'KG',
      wellsight_factor: Number(unitWeight) || 25,
      nominal_pallet_qty: unit === 'LT' ? 1000 : 1250,
      soft_max_pallet_qty: unit === 'LT' ? 1200 : 1500,
      hard_max_pallet_qty: unit === 'LT' ? 2500 : 4500,
      color_hex: colorHex || '#991B1B',
      is_official: false
    })
    .select()
    .single();
  if (error) throw error;
  return data;
};

// ============================================================================
// OFFLINE OUTBOX FIFO DRAIN (Zero duplicates via client_request_id + tmp_id remap)
// ============================================================================
export const drainOfflineOutbox = async (ownerUserId = null) => {
  if (!supabase || (typeof navigator !== 'undefined' && navigator.onLine === false)) {
    return { synced: 0, conflicts: 0, remaining: (await listOutboxMutations(ownerUserId)).length };
  }

  const queue = await listOutboxMutations(ownerUserId);
  let synced = 0;
  let conflicts = 0;
  const tempIdMap = new Map(); // tmp_<uuid> -> real Supabase UUID

  for (const item of queue) {
    if (item.status === 'conflict') {
      conflicts += 1;
      continue;
    }

    // Clonar args y remapear cualquier ID temporal de pallet creado en modo offline
    let callArgs = item.args;
    if (callArgs?.p_payload && typeof callArgs.p_payload === 'object') {
      const clonedPayload = { ...callArgs.p_payload };
      if (typeof clonedPayload.pallet_id === 'string' && clonedPayload.pallet_id.startsWith('tmp_')) {
        const mapped = tempIdMap.get(clonedPayload.pallet_id);
        if (!mapped) {
          await updateOutboxMutation({
            ...item,
            status: 'conflict',
            conflict_detail: { reason: 'Parent offline reception not synced yet.' }
          });
          conflicts += 1;
          continue;
        }
        clonedPayload.pallet_id = mapped;
      }
      if (typeof clonedPayload.target_pallet_id === 'string' && clonedPayload.target_pallet_id.startsWith('tmp_')) {
        const mappedTarget = tempIdMap.get(clonedPayload.target_pallet_id);
        if (!mappedTarget) {
          await updateOutboxMutation({
            ...item,
            status: 'conflict',
            conflict_detail: { reason: 'Target offline pallet not synced yet.' }
          });
          conflicts += 1;
          continue;
        }
        clonedPayload.target_pallet_id = mappedTarget;
      }
      callArgs = { ...callArgs, p_payload: clonedPayload };
    }

    try {
      const { data, error } = await supabase.rpc(item.rpc_name, callArgs);
      if (error) {
        if (isNetworkError(error)) break;
        await updateOutboxMutation({
          ...item,
          status: 'conflict',
          retries: (item.retries || 0) + 1,
          conflict_detail: { reason: error.message }
        });
        conflicts += 1;
        continue;
      }

      if (data?.status === 'CONFLICT') {
        await updateOutboxMutation({
          ...item,
          status: 'conflict',
          conflict_detail: data
        });
        conflicts += 1;
      } else {
        if (item.temp_pallet_id && data?.pallet_id) {
          tempIdMap.set(item.temp_pallet_id, data.pallet_id);
        }
        await removeOutboxMutation(item.client_request_id);
        synced += 1;
      }
    } catch (err) {
      if (isNetworkError(err)) break;
      await updateOutboxMutation({
        ...item,
        status: 'conflict',
        conflict_detail: { reason: String(err?.message || err) }
      });
      conflicts += 1;
    }
  }

  const remaining = (await listOutboxMutations(ownerUserId)).length;
  return { synced, conflicts, remaining };
};

export const discardOutboxMutation = async (clientRequestId) => {
  await removeOutboxMutation(clientRequestId);
};

export const retryOutboxConflict = async (clientRequestId, ownerUserId = null) => {
  const queue = await listOutboxMutations(ownerUserId);
  const found = queue.find((m) => m.client_request_id === clientRequestId);
  if (!found) return;
  await updateOutboxMutation({ ...found, status: 'pending', conflict_detail: null });
  return drainOfflineOutbox(ownerUserId);
};

// ============================================================================
// LEGACY PRODUCT NAME NORMALIZATION + FULL JSON FILE IMPORT TO CLOUD
// ============================================================================
const canonicalizeLegacyProductName = (rawName) => {
  const s = String(rawName || '').trim();
  const u = s.toUpperCase();
  if (s === 'Bentonita (Bolsón)' || u.includes('BENTONITA')) return 'Bentonita';
  if (s === 'BAROID® (Barita Bolsones)' || u.includes('BARITA BOLSONES') || u.includes('BARITA EN BOLSONES') || u === 'BAROID' || u === 'BARITA') return 'BAROID®';
  if (u.includes('CALCIO') || u.includes('CACL')) return 'Cloruro de Calcio (CaCl₂)';
  if (u.includes('BARABLOK')) return 'BARABLOK™ 400 NA';
  if (u.includes('BARACARB')) {
    if (u.includes('COARSE') || u.includes('GRUESO')) return 'BARACARB®-DF COARSE';
    if (u.includes('MEDIUM') || u.includes('MEDIO')) return 'BARACARB®-DF MEDIUM';
    return 'BARACARB®-DF FINE';
  }
  if (u.includes('INVERMUL')) return u.includes('LA') ? 'INVERMUL® LA' : 'INVERMUL®';
  if (u.includes('EZ MUL') || u.includes('EZMUL')) {
    if (u.includes('NT')) return 'EZ MUL® NT';
    return 'EZ MUL® LA';
  }
  if (u.includes('SUPERMUL')) return 'LE SUPERMUL™';
  if (u.includes('GELTONE')) return 'GELTONE® II';
  if (u.includes('DRILTREAT')) return 'DRILTREAT®';
  if (u.includes('RM-63') || u.includes('RM 63')) return 'RM-63™';
  if (u.includes('TAU-MOD') || u.includes('TAUMOD')) return 'TAU-MOD®';
  if (u.includes('CLAY GRABBER')) return 'CLAY GRABBER®';
  if (u.includes('CLAY SYNC')) return 'CLAY SYNC™ II';
  if (u.includes('DEFOAM')) return 'BARA-DEFOAM® HP';
  if (u.includes('OMC')) return 'OMC® 3';
  if (u.includes('STOPPIT')) return 'STOPPIT™';
  if (u.includes('LIME')) return 'LIME FG';
  return s;
};

const buildZoneFromColsRows = (colsArr, rowsCount) => ({
  row_ids: Array.from({ length: Math.max(1, Number(rowsCount) || 4) }, (_, i) => ({
    id: `r_${i + 1}`,
    label: String(i + 1),
    order: i + 1
  })),
  col_ids: colsArr.map((lbl, i) => ({
    id: `c_${String(lbl).toUpperCase().trim()}`,
    label: String(lbl).toUpperCase().trim(),
    order: i + 1
  }))
});

export const importJsonWarehouseToCloud = async ({
  warehouseId,
  activeSector,
  catalog = [],
  existingPallets = [],
  jsonObject,
  onProgress
}) => {
  if (!supabase || !warehouseId || !activeSector) {
    throw new Error('No hay un almacén activo seleccionado.');
  }
  if (!jsonObject || !Array.isArray(jsonObject.pallets)) {
    throw new Error('El archivo JSON no tiene un formato de inventario válido (falta lista "pallets").');
  }

  const rawPallets = jsonObject.pallets.filter((p) => p && Number(p.quantity ?? p.qty ?? 0) > 0);
  if (rawPallets.length === 0) {
    return { imported: 0, skipped: 0, errors: [] };
  }

  // 1. Determinar si el JSON usa zonas duales (solidos + liquidos) o mixto
  const hasDualZones =
    Boolean(jsonObject.warehouseDimensions?.solidos || jsonObject.warehouseDimensions?.liquidos) ||
    rawPallets.some((p) => p.zone === 'solidos' || p.zone === 'liquidos') ||
    activeSector.sector_type === 'dual';

  // 2. Construir layout_config unificando dimensiones del JSON + celdas requeridas por pallets + existentes
  const nextLayout = JSON.parse(JSON.stringify(activeSector.layout_config || { zones: {}, cell_overrides: {} }));
  if (!nextLayout.zones) nextLayout.zones = {};
  if (!nextLayout.cell_overrides) nextLayout.cell_overrides = {};

  const ensureZoneHasSlot = (zoneKey, colLabel, rowNum) => {
    if (!nextLayout.zones[zoneKey]) {
      nextLayout.zones[zoneKey] = { row_ids: [], col_ids: [] };
    }
    const z = nextLayout.zones[zoneKey];
    const cLbl = String(colLabel || 'A').toUpperCase().trim();
    const rLbl = String(Math.max(1, Number(rowNum) || 1));

    if (!z.col_ids.some((c) => c.label === cLbl)) {
      z.col_ids.push({ id: `c_${cLbl}`, label: cLbl, order: z.col_ids.length + 1 });
    }
    const maxRow = Math.max(Number(rLbl), z.row_ids.length);
    for (let r = 1; r <= maxRow; r += 1) {
      const rl = String(r);
      if (!z.row_ids.some((x) => x.label === rl)) {
        z.row_ids.push({ id: `r_${rl}`, label: rl, order: r });
      }
    }
  };

  if (hasDualZones) {
    if (jsonObject.warehouseDimensions?.solidos) {
      const sd = jsonObject.warehouseDimensions.solidos;
      const baseSol = buildZoneFromColsRows(sd.columns || ['A','B','C','D','E','F','G','H'], sd.rows || 6);
      if (!nextLayout.zones.solidos) nextLayout.zones.solidos = baseSol;
      else {
        baseSol.col_ids.forEach((c) => {
          if (!nextLayout.zones.solidos.col_ids.some((x) => x.label === c.label)) nextLayout.zones.solidos.col_ids.push(c);
        });
        baseSol.row_ids.forEach((r) => {
          if (!nextLayout.zones.solidos.row_ids.some((x) => x.label === r.label)) nextLayout.zones.solidos.row_ids.push(r);
        });
      }
    }
    if (jsonObject.warehouseDimensions?.liquidos) {
      const ld = jsonObject.warehouseDimensions.liquidos;
      const baseLiq = buildZoneFromColsRows(ld.columns || ['A','B','C','D','E','F'], ld.rows || 6);
      if (!nextLayout.zones.liquidos) nextLayout.zones.liquidos = baseLiq;
      else {
        baseLiq.col_ids.forEach((c) => {
          if (!nextLayout.zones.liquidos.col_ids.some((x) => x.label === c.label)) nextLayout.zones.liquidos.col_ids.push(c);
        });
        baseLiq.row_ids.forEach((r) => {
          if (!nextLayout.zones.liquidos.row_ids.some((x) => x.label === r.label)) nextLayout.zones.liquidos.row_ids.push(r);
        });
      }
    }
    // Asegurar que la zona 'solidos' y 'liquidos' existan
    if (!nextLayout.zones.solidos) nextLayout.zones.solidos = buildZoneFromColsRows(['A','B','C','D','E','F','G','H'], 6);
    if (!nextLayout.zones.liquidos) nextLayout.zones.liquidos = buildZoneFromColsRows(['A','B','C','D','E','F'], 6);
  } else if (Array.isArray(jsonObject.sectors) && jsonObject.sectors[0]) {
    const s0 = jsonObject.sectors[0];
    if (s0.layout_config?.zones) {
      nextLayout.zones = s0.layout_config.zones;
      nextLayout.cell_overrides = s0.layout_config.cell_overrides || {};
    } else if (Array.isArray(s0.columns)) {
      nextLayout.zones.mixto = buildZoneFromColsRows(s0.columns, s0.rows || 4);
    }
  }

  // Asegurar que cada pallet del JSON tenga su columna y fila en el layout
  rawPallets.forEach((p) => {
    const colLabel = String(p.col || p.column || p.col_label || 'A').toUpperCase().trim();
    const rowNum = Number(p.row || p.row_label || 1);
    const zKey = hasDualZones
      ? (p.zone === 'liquidos' || String(p.unit || '').toUpperCase() === 'LT' ? 'liquidos' : 'solidos')
      : 'mixto';
    ensureZoneHasSlot(zKey, colLabel, rowNum);
  });

  // Ordenar columnas alfabéticamente y filas numéricamente si no estaban ordenadas
  Object.keys(nextLayout.zones).forEach((zk) => {
    nextLayout.zones[zk].col_ids.sort((a, b) => a.label.localeCompare(b.label));
    nextLayout.zones[zk].col_ids.forEach((c, idx) => { c.order = idx + 1; });
    nextLayout.zones[zk].row_ids.sort((a, b) => Number(a.label) - Number(b.label));
    nextLayout.zones[zk].row_ids.forEach((r, idx) => { r.order = idx + 1; });
  });

  // 3. Actualizar el layout del sector en Supabase ANTES de insertar los pallets
  try {
    await saveSectorLayoutCloud({
      warehouseId,
      sectorId: activeSector.id,
      name: activeSector.name,
      sectorType: hasDualZones ? 'dual' : (activeSector.sector_type || 'mixto'),
      layoutConfig: nextLayout,
      relocations: []
    });
  } catch (e) {
    console.warn('Layout expansion during JSON import skipped (maybe editor role):', e);
  }

  // 4. Mapa de catálogo + creación automática de productos custom faltantes
  const workingCatalog = [...catalog];
  const findOrCreateProduct = async (p) => {
    const canonName = canonicalizeLegacyProductName(p.product || p.product_name || '');
    const norm = normalizeProductName(canonName);
    let cat =
      workingCatalog.find((c) => normalizeProductName(c.name) === norm) ||
      workingCatalog.find((c) => c.normalized_name === norm);

    if (!cat && canonName) {
      const unitUpper = String(p.unit || (p.zone === 'liquidos' ? 'LT' : 'KG')).toUpperCase();
      const isLiq = unitUpper === 'LT' || p.zone === 'liquidos';
      try {
        cat = await createCustomProductCloud({
          warehouseId,
          name: canonName,
          productType: isLiq ? 'liquido' : 'solido',
          unit: isLiq ? 'LT' : 'KG',
          unitWeight: Number(p.unitWeight || p.unit_weight || (isLiq ? 208 : 25)),
          defaultPackage: p.packageDetails || p.package_details || (isLiq ? 'Tambor 208 L' : 'Bolsa 25 kg')
        });
        workingCatalog.push(cat);
      } catch (e) {
        return null;
      }
    }
    return cat;
  };

  // Slots ya ocupados en el sector para evitar colisión de índice único
  const occupiedSlots = new Set(
    existingPallets
      .filter((p) => p.sector_id === activeSector.id && (p.status === 'full' || p.status === 'partial'))
      .map((p) => `${p.zone}:${p.col_label}:${p.row_label}`)
  );

  let imported = 0;
  let skipped = 0;
  const errors = [];

  for (let i = 0; i < rawPallets.length; i += 1) {
    const p = rawPallets[i];
    if (onProgress && i % 5 === 0) onProgress(i + 1, rawPallets.length);

    const qty = Number(p.quantity ?? p.qty ?? 0);
    if (qty <= 0) { skipped += 1; continue; }

    const cat = await findOrCreateProduct(p);
    if (!cat) { skipped += 1; continue; }

    const colLabel = String(p.col || p.column || p.col_label || 'A').toUpperCase().trim();
    const rowLabel = String(p.row || p.row_label || '1').trim();
    const isLiquidProd = (cat.product_type || cat.type) === 'liquido';
    const zone = hasDualZones ? (isLiquidProd ? 'liquidos' : 'solidos') : 'mixto';

    if (occupiedSlots.has(`${zone}:${colLabel}:${rowLabel}`)) {
      skipped += 1;
      continue;
    }

    const zCfg = nextLayout.zones[zone];
    const colObj = zCfg?.col_ids?.find((c) => c.label === colLabel);
    const rowObj = zCfg?.row_ids?.find((r) => r.label === rowLabel);
    const colId = colObj?.id || `c_${colLabel}`;
    const rowId = rowObj?.id || `r_${rowLabel}`;

    try {
      const res = await executePalletMutation({
        warehouseId,
        opType: 'BULK_IMPORT',
        payload: {
          sector_id: activeSector.id,
          zone,
          col_id: colId,
          row_id: rowId,
          col_label: colLabel,
          row_label: rowLabel,
          product_id: cat.id,
          lot_number: String(p.lot || p.lot_number || 'IMPORT-JSON').trim() || 'IMPORT-JSON',
          qty,
          nominal_qty: Number(p.capacityNominal || p.nominal_qty || qty),
          unit_weight: Number(p.unitWeight || p.unit_weight || cat.unit_weight || 25),
          package_details: p.packageDetails || p.package_details || cat.default_package,
          expiry_date: p.expiry_date || null,
          remito_number: p.remito_ref || 'IMPORT-JSON',
          notes: `Importado desde archivo JSON (${jsonObject.plant || 'Respaldo'})`
        },
        label: `JSON Import ${cat.name}`
      });
      if (res?.status === 'OK') {
        occupiedSlots.add(`${zone}:${colLabel}:${rowLabel}`);
        imported += 1;
      } else {
        skipped += 1;
      }
    } catch (err) {
      skipped += 1;
      errors.push(`${colLabel}${rowLabel} (${cat.name}): ${String(err?.message || err)}`);
    }
  }

  return { imported, skipped, errors };
};

// ============================================================================
// 1-CLICK LOCAL LEGACY MIGRATION TO CLOUD WAREHOUSE
// ============================================================================
export const importLocalPalletsToCloud = async ({ warehouseId, sector, catalog, localPallets = [] }) => {
  return importJsonWarehouseToCloud({
    warehouseId,
    activeSector: sector,
    catalog,
    existingPallets: [],
    jsonObject: { plant: 'Navegador Local', pallets: localPallets }
  });
};

export const saveWarehouseBariteSilosCloud = async (warehouseId, silos, ownerUserId = null) => {
  const cleanSilos = Array.isArray(silos) ? silos : [];
  const rpcArgs = {
    p_warehouse_id: warehouseId,
    p_silos: cleanSilos
  };

  const enqueueSilos = async () => {
    // Reemplazar si ya había una actualización de silos pendiente para este mismo almacén y usuario
    const existing = await listOutboxMutations(ownerUserId);
    for (const m of existing) {
      if (m.rpc_name === 'save_warehouse_barite_silos' && m.warehouse_id === warehouseId) {
        await removeOutboxMutation(m.client_request_id);
      }
    }
    const clientRequestId = generateRequestId();
    await enqueueOfflineMutation({
      client_request_id: clientRequestId,
      warehouse_id: warehouseId,
      owner_user_id: ownerUserId,
      rpc_name: 'save_warehouse_barite_silos',
      args: rpcArgs,
      label: `Silos de Barita (${cleanSilos.length})`
    });
    return { status: 'QUEUED_OFFLINE', client_request_id: clientRequestId };
  };

  if (!supabase || (typeof navigator !== 'undefined' && navigator.onLine === false)) {
    return enqueueSilos();
  }

  try {
    const { data, error } = await supabase.rpc('save_warehouse_barite_silos', rpcArgs);
    if (error) {
      if (isNetworkError(error)) return enqueueSilos();
      throw error;
    }
    return data;
  } catch (err) {
    if (isNetworkError(err)) return enqueueSilos();
    throw err;
  }
};

export { OFFICIAL_BAROID_CATALOG };
