import { supabase, normalizeAuthEmail, extractEmployeeId } from './supabaseClient';
import {
  saveWarehouseCache,
  loadWarehouseCache,
  enqueueOfflineMutation,
  listOutboxMutations,
  updateOutboxMutation,
  removeOutboxMutation,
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
export const signUpOperator = async ({ firstName, lastName, identifier, password, company }) => {
  if (!supabase) throw new Error('Cloud not configured');
  const email = normalizeAuthEmail(identifier);
  const employeeId = extractEmployeeId(identifier);
  if (!email) throw new Error('Ingresa un correo o legajo válido.');

  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      data: {
        first_name: String(firstName || '').trim(),
        last_name: String(lastName || '').trim(),
        employee_id: employeeId || '',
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
  if (!email) throw new Error('Ingresa un correo o legajo válido.');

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

export const fetchMyProfile = async (userId) => {
  if (!supabase || !userId) return null;
  const { data, error } = await supabase
    .from('profiles')
    .select('id, first_name, last_name, employee_id, company, global_role, initials, avatar_color')
    .eq('id', userId)
    .maybeSingle();
  if (error) throw error;
  return data;
};

// ============================================================================
// WAREHOUSE ACCESS & MANAGEMENT RPCs
// ============================================================================
export const fetchCommandCenterSummary = async () => {
  if (!supabase) return { warehouses: [], product_matrix: [], total_in_transit: 0 };
  const { data, error } = await supabase.rpc('get_command_center_summary');
  if (error) throw error;
  return data || { warehouses: [], product_matrix: [], total_in_transit: 0 };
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
  label = ''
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

  if (!supabase || (typeof navigator !== 'undefined' && navigator.onLine === false)) {
    await enqueueOfflineMutation({
      client_request_id: clientRequestId,
      warehouse_id: warehouseId,
      rpc_name: 'mutate_pallet_atomic',
      args: rpcArgs,
      label: label || opType
    });
    return { status: 'QUEUED_OFFLINE', client_request_id: clientRequestId };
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
        rpc_name: 'mutate_pallet_atomic',
        args: rpcArgs,
        label: label || opType
      });
      return { status: 'QUEUED_OFFLINE', client_request_id: clientRequestId };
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
// OFFLINE OUTBOX FIFO DRAIN (Zero duplicates via client_request_id)
// ============================================================================
export const drainOfflineOutbox = async () => {
  if (!supabase || (typeof navigator !== 'undefined' && navigator.onLine === false)) {
    return { synced: 0, conflicts: 0, remaining: (await listOutboxMutations()).length };
  }

  const queue = await listOutboxMutations();
  let synced = 0;
  let conflicts = 0;

  for (const item of queue) {
    if (item.status === 'conflict') {
      conflicts += 1;
      continue;
    }
    try {
      const { data, error } = await supabase.rpc(item.rpc_name, item.args);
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

  const remaining = (await listOutboxMutations()).length;
  return { synced, conflicts, remaining };
};

// ============================================================================
// 1-CLICK LOCAL LEGACY MIGRATION TO CLOUD WAREHOUSE
// ============================================================================
export const importLocalPalletsToCloud = async ({ warehouseId, sector, catalog, localPallets = [] }) => {
  if (!supabase || !warehouseId || !sector) return { imported: 0, skipped: 0 };

  const catByNorm = new Map();
  catalog.forEach((c) => {
    catByNorm.set(normalizeProductName(c.name), c);
  });

  let imported = 0;
  let skipped = 0;

  for (const p of localPallets) {
    const qty = Number(p.quantity ?? p.qty ?? 0);
    if (qty <= 0) { skipped += 1; continue; }

    const prodNorm = normalizeProductName(p.product || p.product_name || '');
    let cat = catByNorm.get(prodNorm);
    if (!cat) {
      // Fallback por coincidencia parcial controlada contra el catálogo oficial
      cat = catalog.find((c) => normalizeProductName(c.name) === prodNorm) ||
            catalog.find((c) => prodNorm.includes(normalizeProductName(c.name)));
    }
    if (!cat) { skipped += 1; continue; }

    const colLabel = String(p.col || p.column || 'A').toUpperCase().trim();
    const rowLabel = String(p.row || '1').trim();
    const zone = sector.sector_type === 'dual'
      ? (cat.product_type === 'liquido' ? 'liquidos' : 'solidos')
      : 'mixto';

    try {
      const res = await executePalletMutation({
        warehouseId,
        opType: 'BULK_IMPORT',
        payload: {
          sector_id: sector.id,
          zone,
          col_id: `c_${colLabel}`,
          row_id: `r_${rowLabel}`,
          col_label: colLabel,
          row_label: rowLabel,
          product_id: cat.id,
          lot_number: p.lot || 'IMPORT-LOCAL',
          qty,
          nominal_qty: Number(p.capacityNominal || qty),
          unit_weight: Number(p.unitWeight || cat.unit_weight),
          package_details: p.packageDetails || cat.default_package,
          notes: 'Migración 1-Clic desde almacenamiento local del navegador'
        },
        label: `Import ${cat.name}`
      });
      if (res?.status === 'OK') imported += 1;
      else skipped += 1;
    } catch (e) {
      skipped += 1;
    }
  }

  return { imported, skipped };
};

export { OFFICIAL_BAROID_CATALOG };
