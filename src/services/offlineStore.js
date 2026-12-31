/**
 * Capa de persistencia offline-first basada en IndexedDB (sin dependencias externas)
 * + Puente liviano único (`lmp_warehouse_state`) para compatibilidad 100% con InventoryConciliation.jsx.
 * Reemplaza el antiguo Multi-Ring Vault de 4x-6x en localStorage eliminando QuotaExceededError.
 */

const DB_NAME = 'baroid_warehouse_offline_v1';
const DB_VERSION = 1;
const STORE_CACHE = 'warehouse_cache';
const STORE_OUTBOX = 'mutation_outbox';
const STORE_META = 'sync_meta';

const REDUNDANT_LEGACY_KEYS = [
  'lmp_warehouse_state_vault',
  'baroid_warehouse_backup_persistent',
  'lmp_warehouse_last_known_good',
  'lmp_warehouse_pre_update_snapshot',
  'warehouse_lots_data_v1',
  'baroid_warehouse_lots_v1',
  'warehouse_lots_backup'
];

let dbPromise = null;

const openDB = () => {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  if (dbPromise) return dbPromise;

  dbPromise = new Promise((resolve) => {
    try {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_CACHE)) {
          db.createObjectStore(STORE_CACHE, { keyPath: 'warehouseId' });
        }
        if (!db.objectStoreNames.contains(STORE_OUTBOX)) {
          const outbox = db.createObjectStore(STORE_OUTBOX, { keyPath: 'client_request_id' });
          outbox.createIndex('created_at', 'created_at', { unique: false });
        }
        if (!db.objectStoreNames.contains(STORE_META)) {
          db.createObjectStore(STORE_META, { keyPath: 'key' });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch (e) {
      resolve(null);
    }
  });
  return dbPromise;
};

const runTx = async (storeName, mode, fn) => {
  const db = await openDB();
  if (!db) return null;
  return new Promise((resolve, reject) => {
    try {
      const tx = db.transaction(storeName, mode);
      const store = tx.objectStore(storeName);
      const req = fn(store);
      tx.oncomplete = () => resolve(req?.result ?? true);
      tx.onerror = () => reject(tx.error);
    } catch (e) {
      reject(e);
    }
  });
};

export const saveWarehouseCache = async (warehouseId, snapshot) => {
  if (!warehouseId) return;
  try {
    await runTx(STORE_CACHE, 'readwrite', (s) =>
      s.put({ warehouseId, ...snapshot, cachedAt: new Date().toISOString() })
    );
  } catch (e) {
    console.warn('IndexedDB cache write skipped:', e);
  }
};

export const loadWarehouseCache = async (warehouseId) => {
  if (!warehouseId) return null;
  try {
    return await runTx(STORE_CACHE, 'readonly', (s) => s.get(warehouseId));
  } catch (e) {
    return null;
  }
};

export const enqueueOfflineMutation = async (mutation) => {
  const record = {
    client_request_id: mutation.client_request_id || (crypto?.randomUUID ? crypto.randomUUID() : `mut-${Date.now()}-${Math.random()}`),
    warehouse_id: mutation.warehouse_id,
    owner_user_id: mutation.owner_user_id || null,
    rpc_name: mutation.rpc_name || 'mutate_pallet_atomic',
    args: mutation.args,
    label: mutation.label || mutation.args?.p_op_type || 'MUTATION',
    temp_pallet_id: mutation.temp_pallet_id || null,
    created_at: new Date().toISOString(),
    retries: 0,
    status: 'pending',
    conflict_detail: null
  };
  try {
    await runTx(STORE_OUTBOX, 'readwrite', (s) => s.put(record));
  } catch (e) {
    console.warn('Failed to enqueue offline mutation:', e);
  }
  return record;
};

export const listOutboxMutations = async (ownerUserId = null) => {
  try {
    const items = await runTx(STORE_OUTBOX, 'readonly', (s) => s.getAll());
    if (!Array.isArray(items)) return [];
    const filtered = ownerUserId
      ? items.filter((item) => !item.owner_user_id || item.owner_user_id === ownerUserId)
      : items;
    return filtered.sort((a, b) => String(a.created_at).localeCompare(String(b.created_at)));
  } catch (e) {
    return [];
  }
};

export const updateOutboxMutation = async (record) => {
  try {
    await runTx(STORE_OUTBOX, 'readwrite', (s) => s.put(record));
  } catch (e) {
    console.warn('Failed updating outbox mutation:', e);
  }
};

export const removeOutboxMutation = async (clientRequestId) => {
  try {
    await runTx(STORE_OUTBOX, 'readwrite', (s) => s.delete(clientRequestId));
  } catch (e) {
    console.warn('Failed deleting outbox mutation:', e);
  }
};

export const setSyncMeta = async (key, value) => {
  try {
    await runTx(STORE_META, 'readwrite', (s) => s.put({ key, value, updatedAt: new Date().toISOString() }));
  } catch (e) {}
};

export const getSyncMeta = async (key) => {
  try {
    const row = await runTx(STORE_META, 'readonly', (s) => s.get(key));
    return row ? row.value : null;
  } catch (e) {
    return null;
  }
};

/**
 * Puente Liviano de Compatibilidad 1x con InventoryConciliation.jsx (debounced 300ms).
 * Proyecta SOLO el almacén activo sin duplicar el catálogo ni crear 5 copias redundantes.
 */
let bridgeTimer = null;
let legacyCleaned = false;

export const syncWarehouseToLegacyBridge = ({ warehouse, sectors = [], pallets = [] }) => {
  if (typeof window === 'undefined' || !warehouse) return;

  if (bridgeTimer) clearTimeout(bridgeTimer);
  bridgeTimer = setTimeout(() => {
    try {
      // Limpiar claves vault redundantes una sola vez tras migrar a IndexedDB
      if (!legacyCleaned) {
        REDUNDANT_LEGACY_KEYS.forEach((k) => {
          try { localStorage.removeItem(k); } catch (e) {}
        });
        legacyCleaned = true;
      }

      const sectorKeyById = new Map();
      const legacySectors = sectors.map((s) => {
        const legacyId = s.legacy_key || s.id || 'principal';
        sectorKeyById.set(s.id, legacyId);
        const cfg = s.layout_config?.zones || {};
        const primaryZone = cfg.solidos || cfg.mixto || { row_ids: [], col_ids: [] };
        return {
          id: legacyId,
          name: s.name,
          type: s.sector_type || s.type || 'mixto',
          rows: primaryZone.row_ids?.length || 4,
          columns: (primaryZone.col_ids || []).map((c) => c.label)
        };
      });

      const activePallets = pallets
        .filter((p) => Number(p.qty ?? p.quantity ?? 0) > 0 && p.status !== 'depleted' && p.status !== 'voided' && p.status !== 'in_transit')
        .map((p) => ({
          id: p.id,
          sectorId: sectorKeyById.get(p.sector_id) || p.sectorId || 'principal',
          zone: p.zone || 'mixto',
          col: p.col_label || p.col || 'A',
          column: p.col_label || p.col || 'A',
          row: Number(p.row_label || p.row) || 1,
          product: p.product_name || p.product,
          lot: p.lot_number || p.lot || 'S/L',
          quantity: Number(p.qty ?? p.quantity ?? 0),
          capacityNominal: Number(p.nominal_qty ?? p.capacityNominal ?? p.qty ?? 0),
          unit: p.unit || 'KG',
          packageDetails: p.package_details || p.packageDetails || '',
          unitWeight: Number(p.unit_weight ?? p.unitWeight ?? 25),
          status: p.status || 'full'
        }));

      const projection = {
        plant: warehouse.name,
        activeWarehouseId: warehouse.id,
        activeWarehouseCode: warehouse.code,
        version: '4.0-cloud-bridge',
        lastUpdated: new Date().toISOString(),
        sectors: legacySectors,
        activeSectorId: legacySectors[0]?.id || 'principal',
        pallets: activePallets,
        bariteSilos: Array.isArray(warehouse?.metadata?.barite_silos) ? warehouse.metadata.barite_silos : []
      };

      localStorage.setItem('lmp_warehouse_state', JSON.stringify(projection));
      window.dispatchEvent(
        new CustomEvent('baroid:warehouse-synced', {
          detail: { warehouseId: warehouse.id, warehouseName: warehouse.name, updatedAt: projection.lastUpdated }
        })
      );
    } catch (e) {
      console.warn('Legacy bridge projection skipped:', e);
    }
  }, 300);
};

export const readLegacyLocalPallets = () => {
  try {
    const raw = localStorage.getItem('lmp_warehouse_state');
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed?.pallets)) return [];
    return parsed.pallets.filter((p) => Number(p.quantity ?? p.qty ?? 0) > 0);
  } catch (e) {
    return [];
  }
};
