import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import Icon from './Icon';
import { supabase } from '../services/supabaseClient';
import {
  fetchMyProfile,
  fetchCommandCenterSummary,
  loadWarehouseFull,
  executePalletMutation,
  saveSectorLayoutCloud,
  drainOfflineOutbox,
  discardOutboxMutation,
  retryOutboxConflict,
  generateRequestId,
  importLocalPalletsToCloud,
  importJsonWarehouseToCloud,
  saveWarehouseBariteSilosCloud,
  signOutOperator
} from '../services/warehouseApi';
import { WarehouseRealtimeManager } from '../services/realtimeBus';
import {
  listOutboxMutations,
  readLegacyLocalPallets,
  saveWarehouseCache,
  syncWarehouseToLegacyBridge
} from '../services/offlineStore';
import { OFFICIAL_BAROID_CATALOG, buildDefaultZoneConfig } from '../data/baroidProductCatalog';
import { isTypingTarget } from '../utils/keyboardNavigation';
import { useWarehouseI18n } from '../hooks/useWarehouseI18n';

import AuthScreen from './warehouse/auth/AuthScreen';
import JoinWarehouseModal from './warehouse/auth/JoinWarehouseModal';
import SharePermissionsModal from './warehouse/auth/SharePermissionsModal';
import NewWarehouseWizard from './warehouse/builder/NewWarehouseWizard';
import CommandCenterView from './warehouse/views/CommandCenterView';
import WarehouseMapView from './warehouse/map/WarehouseMapView';
import LotTraceabilityView from './warehouse/views/LotTraceabilityView';
import WarehouseBuilderView from './warehouse/views/WarehouseBuilderView';
import ReceptionModal from './warehouse/modals/ReceptionModal';
import PalletActionModal from './warehouse/modals/PalletActionModal';
import TransferModal from './warehouse/modals/TransferModal';
import IncomingTransfersModal from './warehouse/modals/IncomingTransfersModal';

const LOCAL_WAREHOUSE_ID = '__local_offline_wh__';

const buildLocalFallbackBundle = () => {
  const legacyPallets = readLegacyLocalPallets();
  const catalog = OFFICIAL_BAROID_CATALOG.map((c, idx) => ({
    id: `local_cat_${idx}`,
    sap_code: c.sapCode,
    name: c.name,
    product_type: c.type,
    default_package: c.defaultPackage,
    unit_weight: c.unitWeight,
    unit: c.unit,
    nominal_pallet_qty: c.nominalPallet,
    soft_max_pallet_qty: c.softMax,
    hard_max_pallet_qty: c.hardMax,
    color_hex: c.color
  }));

  const sector = {
    id: 'local_sec_principal',
    legacy_key: 'principal',
    name: 'Zona de Productos Químicos',
    sector_type: 'mixto',
    layout_config: {
      zones: { mixto: buildDefaultZoneConfig(4, 12) },
      cell_overrides: {}
    }
  };

  const pallets = legacyPallets.map((p, idx) => {
    const colLabel = String(p.col || p.column || 'A').toUpperCase();
    const rowLabel = String(p.row || '1');
    const cat = catalog.find((c) => c.name.toLowerCase() === String(p.product || '').toLowerCase()) || catalog[0];
    return {
      id: p.id || `local_pal_${idx}`,
      warehouse_id: LOCAL_WAREHOUSE_ID,
      sector_id: sector.id,
      zone: 'mixto',
      col_id: `c_${colLabel}`,
      row_id: `r_${rowLabel}`,
      col_label: colLabel,
      row_label: rowLabel,
      product_id: cat.id,
      product_name: p.product || cat.name,
      lot_number: p.lot || 'S/L',
      qty: Number(p.quantity ?? p.qty ?? 0),
      nominal_qty: Number(p.capacityNominal ?? p.quantity ?? 0),
      unit: p.unit || cat.unit,
      unit_weight: Number(p.unitWeight ?? cat.unit_weight),
      status: Number(p.quantity) < Number(p.capacityNominal || p.quantity) ? 'partial' : 'full',
      row_version: 1
    };
  });

  return {
    warehouse: { id: LOCAL_WAREHOUSE_ID, code: 'LOCAL', name: 'Almacén Local (Sin Nube)', warehouse_type: 'plant' },
    sectors: [sector],
    pallets,
    catalog,
    incomingTransfers: []
  };
};

const WarehouseLotsSystem = ({ lang = 'es', setLang, darkMode, setDarkMode }) => {
  const tw = useWarehouseI18n(lang);
  const rtRef = useRef(null);
  const activeWarehouseIdRef = useRef('');
  const loadSeqRef = useRef(0);
  const rtReloadTimerRef = useRef(null);

  // Auth & Mode
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState(null);
  const [profile, setProfile] = useState(null);
  const [isLocalMode, setIsLocalMode] = useState(false);
  const [showSwitchOperator, setShowSwitchOperator] = useState(false);

  // Navigation & Active Warehouse
  const [activeView, setActiveView] = useState('command'); // 'command' | 'map' | 'lots' | 'builder'
  const [summary, setSummary] = useState({ warehouses: [], product_matrix: [], total_in_transit: 0 });
  const [summaryLoading, setSummaryLoading] = useState(false);
  const [activeWarehouseId, setActiveWarehouseId] = useState(() => localStorage.getItem('baroid_active_wh_id') || '');
  const [activeBundle, setActiveBundle] = useState(null);
  const [activeSectorId, setActiveSectorId] = useState('');
  const [mapFilterInit, setMapFilterInit] = useState('');
  const [lotTraceInit, setLotTraceInit] = useState('');

  // Realtime, Presence & Offline Outbox
  const [syncStatus, setSyncStatus] = useState(() =>
    typeof navigator !== 'undefined' && navigator.onLine === false ? 'offline' : 'idle'
  ); // 'live' | 'connecting' | 'offline' | 'idle'
  const [presenceUsers, setPresenceUsers] = useState([]);
  const [showPresencePopover, setShowPresencePopover] = useState(false);
  const [showOutboxPopover, setShowOutboxPopover] = useState(false);
  const [syncingOutbox, setSyncingOutbox] = useState(false);
  const [outboxItems, setOutboxItems] = useState([]);
  const [toastMsg, setToastMsg] = useState(null);
  const [undoDelete, setUndoDelete] = useState(null); // { pallet, id } — ventana 8s para Deshacer en 1 clic
  const undoTimerRef = useRef(null);
  const presencePopoverRef = useRef(null);
  const outboxPopoverRef = useRef(null);

  // Modals
  const [showJoinModal, setShowJoinModal] = useState(false);
  const [showNewWizard, setShowNewWizard] = useState(false);
  const [shareTargetWh, setShareTargetWh] = useState(null);
  const [receptionSlot, setReceptionSlot] = useState(null);
  const [actionPallet, setActionPallet] = useState(null);
  const [transferPallet, setTransferPallet] = useState(null);
  const [showIncomingModal, setShowIncomingModal] = useState(false);

  const showToast = useCallback((text) => {
    setToastMsg({ text, id: Date.now() });
    setTimeout(() => setToastMsg((prev) => (prev && Date.now() - prev.id >= 3800 ? null : prev)), 4000);
  }, []);

  const refreshOutbox = useCallback(async () => {
    const items = await listOutboxMutations(user?.id || null);
    setOutboxItems(items);
    return items;
  }, [user?.id]);

  // 1. Auth Session Bootstrap
  useEffect(() => {
    if (!supabase) {
      setAuthReady(true);
      setIsLocalMode(true);
      return;
    }

    let mounted = true;
    const initAuth = async () => {
      try {
        const { data } = await supabase.auth.getSession();
        if (!mounted) return;
        const sessUser = data?.session?.user || null;
        setUser(sessUser);
        if (sessUser) {
          const prof = await fetchMyProfile(sessUser.id);
          if (mounted) setProfile(prof);
        }
      } catch (e) {
        console.warn('Auth bootstrap warning:', e);
      } finally {
        if (mounted) setAuthReady(true);
      }
    };
    initAuth();

    const { data: sub } = supabase.auth.onAuthStateChange((_event, session) => {
      // IMPORTANTE (Supabase v2): callback 100% síncrono para evitar deadlock con updateUser/signIn
      const nextUser = session?.user || null;
      setUser(nextUser);
      if (nextUser) {
        setIsLocalMode(false);
      } else {
        setProfile(null);
      }
    });

    return () => {
      mounted = false;
      sub?.subscription?.unsubscribe();
    };
  }, []);

  // Cargar perfil fuera del callback de onAuthStateChange (libera el Auth lock de Supabase)
  useEffect(() => {
    if (!user?.id || isLocalMode) return;
    let active = true;
    fetchMyProfile(user.id)
      .then((prof) => {
        if (active && prof) setProfile(prof);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [user?.id, isLocalMode]);

  useEffect(() => {
    activeWarehouseIdRef.current = activeWarehouseId;
  }, [activeWarehouseId]);

  // 2. Load Command Center Summary when signed in
  const loadSummary = useCallback(async () => {
    if (!user || isLocalMode) return;
    setSummaryLoading(true);
    try {
      const res = await fetchCommandCenterSummary(user.id);
      setSummary(res);
      if (res.warehouses?.length > 0) {
        const exists = res.warehouses.some((w) => w.id === activeWarehouseIdRef.current);
        if (!exists) {
          setActiveWarehouseId(res.warehouses[0].id);
        }
      } else {
        setActiveWarehouseId('');
        setActiveBundle(null);
      }
    } catch (e) {
      console.warn('Error loading command center:', e);
    } finally {
      setSummaryLoading(false);
    }
  }, [user, isLocalMode]);

  useEffect(() => {
    if (user && !isLocalMode) {
      loadSummary();
      refreshOutbox();
    }
  }, [user, isLocalMode, loadSummary, refreshOutbox]);

  // 3. Load Active Warehouse Full Data (Cloud or Local Mode) with sequence guard against out-of-order responses
  const reloadActiveWarehouse = useCallback(
    async (whId = activeWarehouseIdRef.current) => {
      if (isLocalMode) {
        setActiveBundle((prev) => prev || buildLocalFallbackBundle());
        setActiveSectorId('local_sec_principal');
        return;
      }
      if (!user || !whId) return;
      const reqSeq = ++loadSeqRef.current;
      try {
        localStorage.setItem('baroid_active_wh_id', whId);
        const bundle = await loadWarehouseFull(whId);
        if (reqSeq !== loadSeqRef.current) return;
        if (bundle) {
          setActiveBundle(bundle);
          setActiveSectorId((prev) =>
            bundle.sectors.some((s) => s.id === prev) ? prev : bundle.sectors[0]?.id || ''
          );
          if (bundle.fromCache) setSyncStatus('offline');
        }
      } catch (e) {
        console.warn('Error loading warehouse:', e);
      }
    },
    [isLocalMode, user]
  );

  const scheduleRealtimeReload = useCallback(
    (whId) => {
      if (rtReloadTimerRef.current) clearTimeout(rtReloadTimerRef.current);
      rtReloadTimerRef.current = setTimeout(() => {
        rtReloadTimerRef.current = null;
        reloadActiveWarehouse(whId);
      }, 300);
    },
    [reloadActiveWarehouse]
  );

  useEffect(() => {
    if (isLocalMode) {
      const b = buildLocalFallbackBundle();
      setActiveBundle(b);
      setActiveSectorId(b.sectors[0].id);
      setActiveView('map');
    } else if (user && activeWarehouseId) {
      reloadActiveWarehouse(activeWarehouseId);
    }
  }, [isLocalMode, user, activeWarehouseId, reloadActiveWarehouse]);

  // 4. Realtime WebSocket + BroadcastChannel Subscription
  useEffect(() => {
    if (isLocalMode || !user || !activeWarehouseId || !profile) return;

    if (!rtRef.current) {
      rtRef.current = new WarehouseRealtimeManager();
    }
    const mgr = rtRef.current;
    const myWhEntry = summary.warehouses?.find((w) => w.id === activeWarehouseId);

    const unsub = mgr.subscribe(async (ev) => {
      if (ev.type === 'STATUS') {
        setSyncStatus(ev.status);
      } else if (ev.type === 'PRESENCE') {
        setPresenceUsers(ev.users || []);
      } else if (ev.type === 'PG_CHANGE') {
        if (ev.table === 'warehouse_members') {
          if (ev.newRow?.user_id === user.id && ev.newRow?.status === 'revoked') {
            showToast(lang === 'es' ? 'Tu acceso a este almacén fue revocado.' : 'Your access to this warehouse was revoked.');
            setActiveBundle(null);
            setActiveView('command');
            loadSummary();
            return;
          }
          // Actualizar permisos en vivo (ej. viewer -> editor) sin requerir F5
          loadSummary();
        }
        scheduleRealtimeReload(activeWarehouseId);
        if (ev.table === 'stock_transfers') loadSummary();
      } else if (ev.type === 'ONLINE_RECOVERED' || ev.type === 'RESYNC_NEEDED') {
        const res = await drainOfflineOutbox(user.id);
        await refreshOutbox();
        if (res.synced > 0) {
          showToast(lang === 'es' ? `✓ ${res.synced} cambio(s) offline sincronizados.` : `✓ ${res.synced} offline change(s) synced.`);
        }
        scheduleRealtimeReload(activeWarehouseId);
        loadSummary();
      }
    });

    mgr.connect(activeWarehouseId, { ...profile, currentRole: myWhEntry?.my_role || 'viewer' });

    return () => {
      unsub();
    };
  }, [isLocalMode, user, activeWarehouseId, profile, summary.warehouses, scheduleRealtimeReload, loadSummary, refreshOutbox, showToast, lang]);

  useEffect(() => {
    return () => {
      if (rtReloadTimerRef.current) clearTimeout(rtReloadTimerRef.current);
      rtRef.current?.destroy();
    };
  }, []);

  // Global view switching hotkeys (1-4 outside inputs)
  useEffect(() => {
    const onKey = (e) => {
      if (isTypingTarget(e.target) || e.ctrlKey || e.metaKey || e.altKey) return;
      if (!user && !isLocalMode) return;
      if (e.key === '1' && !isLocalMode) setActiveView('command');
      if (e.key === '2') setActiveView('map');
      if (e.key === '3' && !isLocalMode) setActiveView('lots');
      if (e.key === '4') setActiveView('builder');
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [user, isLocalMode]);

  const activeWhSummary = useMemo(
    () => summary.warehouses?.find((w) => w.id === activeWarehouseId) || null,
    [summary.warehouses, activeWarehouseId]
  );

  const currentRole = isLocalMode
    ? 'owner'
    : profile?.global_role === 'super_admin'
      ? 'owner'
      : activeWhSummary?.my_role || 'viewer';

  const canEdit = currentRole === 'owner' || currentRole === 'editor';
  const canEditStructure = currentRole === 'owner';

  const localLegacyCount = useMemo(() => {
    if (isLocalMode) return 0;
    return readLegacyLocalPallets().length;
  }, [isLocalMode, activeBundle?.pallets?.length]);

  useEffect(() => {
    if (!showPresencePopover && !showOutboxPopover) return;
    const onDocDown = (e) => {
      if (showPresencePopover && presencePopoverRef.current && !presencePopoverRef.current.contains(e.target)) {
        setShowPresencePopover(false);
      }
      if (showOutboxPopover && outboxPopoverRef.current && !outboxPopoverRef.current.contains(e.target)) {
        setShowOutboxPopover(false);
      }
    };
    document.addEventListener('mousedown', onDocDown);
    return () => document.removeEventListener('mousedown', onDocDown);
  }, [showPresencePopover, showOutboxPopover]);

  // Detección global online/offline independiente del canal WebSocket (garantiza flush aunque se edite en otra vista)
  useEffect(() => {
    if (typeof window === 'undefined' || isLocalMode) return;
    const onOffline = () => setSyncStatus('offline');
    const onOnline = async () => {
      setSyncStatus('connecting');
      const items = await listOutboxMutations(user?.id || null);
      if (items.length > 0 && user) {
        setSyncingOutbox(true);
        try {
          const res = await drainOfflineOutbox(user.id);
          await refreshOutbox();
          if (res.synced > 0) {
            showToast(
              lang === 'es'
                ? `✓ Conexión recuperada: ${res.synced} cambio(s) sincronizados.`
                : `✓ Back online: ${res.synced} change(s) synced.`
            );
          }
          if (activeWarehouseId) await reloadActiveWarehouse(activeWarehouseId);
          loadSummary();
        } finally {
          setSyncingOutbox(false);
        }
      }
    };
    window.addEventListener('offline', onOffline);
    window.addEventListener('online', onOnline);
    return () => {
      window.removeEventListener('offline', onOffline);
      window.removeEventListener('online', onOnline);
    };
  }, [isLocalMode, user, activeWarehouseId, refreshOutbox, showToast, lang, reloadActiveWarehouse, loadSummary]);

  // Presence soft-lock helper when opening/closing pallet or reception modals
  const setEditingSlotPresence = useCallback((slotKey, slotLabel = null) => {
    rtRef.current?.setEditingSlot(slotKey, slotLabel);
  }, []);

  const openReceptionModal = (slot) => {
    setReceptionSlot(slot);
    if (slot && rtRef.current) {
      rtRef.current.setEditingSlot(`${slot.zone}:${slot.colId}:${slot.rowId}`, `${slot.colLabel}${slot.rowLabel}`);
    }
  };
  const closeReceptionModal = () => {
    setReceptionSlot(null);
    rtRef.current?.setEditingSlot(null, null);
  };

  const openPalletModal = (pallet) => {
    setActionPallet(pallet);
    if (pallet && rtRef.current) {
      rtRef.current.setEditingSlot(`${pallet.zone}:${pallet.col_id}:${pallet.row_id}`, `${pallet.col_label}${pallet.row_label}`);
    }
  };
  const closePalletModal = () => {
    setActionPallet(null);
    rtRef.current?.setEditingSlot(null, null);
  };

  // Handlers for Reception, Consumption/Recount, Move/Swap & Layout Save (Cloud + Optimistic Offline + Local Mode)
  const handleConfirmReception = async (payload) => {
    if (isLocalMode && activeBundle) {
      const newPal = {
        id: `local_${Date.now()}`,
        warehouse_id: LOCAL_WAREHOUSE_ID,
        ...payload,
        status: 'full',
        row_version: 1
      };
      const nextBundle = { ...activeBundle, pallets: [...activeBundle.pallets, newPal] };
      setActiveBundle(nextBundle);
      syncWarehouseToLegacyBridge(nextBundle);
      showToast(`✓ ${payload.product_name} (${payload.col_label}${payload.row_label})`);
      return;
    }

    const tempPalletId = `tmp_${generateRequestId()}`;
    const res = await executePalletMutation({
      warehouseId: activeWarehouseId,
      opType: 'RECEPTION',
      payload,
      label: `${lang === 'en' ? 'Receive' : 'Recepción'} ${payload.product_name} (${payload.col_label}${payload.row_label})`,
      tempPalletId,
      ownerUserId: user?.id || null
    });
    if (res?.status === 'CONFLICT') {
      showToast(tw('conflictSlotOccupiedToast'));
      await reloadActiveWarehouse(activeWarehouseId);
      loadSummary();
    } else if (res?.status === 'QUEUED_OFFLINE') {
      if (activeBundle) {
        const optimisticPal = {
          id: tempPalletId,
          warehouse_id: activeWarehouseId,
          sector_id: payload.sector_id,
          zone: payload.zone,
          col_id: payload.col_id,
          row_id: payload.row_id,
          col_label: payload.col_label,
          row_label: payload.row_label,
          product_id: payload.product_id,
          product_name: payload.product_name,
          lot_number: payload.lot_number,
          qty: Number(payload.qty || 0),
          nominal_qty: Number(payload.nominal_qty || payload.qty || 0),
          unit: payload.unit || 'KG',
          unit_weight: Number(payload.unit_weight || 25),
          package_details: payload.package_details || '',
          status: 'full',
          row_version: 1,
          _offlinePending: true
        };
        const nextBundle = { ...activeBundle, pallets: [...activeBundle.pallets, optimisticPal] };
        setActiveBundle(nextBundle);
        await saveWarehouseCache(activeWarehouseId, nextBundle);
        syncWarehouseToLegacyBridge(nextBundle);
      }
      await refreshOutbox();
      showToast(
        lang === 'es'
          ? `📴 Guardado offline: ${payload.product_name} (${payload.col_label}${payload.row_label}). Se subirá al volver la señal.`
          : `📴 Saved offline: ${payload.product_name} (${payload.col_label}${payload.row_label}). Will sync when back online.`
      );
    } else {
      showToast(`✓ ${payload.product_name} (${payload.col_label}${payload.row_label})`);
      await reloadActiveWarehouse(activeWarehouseId);
      loadSummary();
    }
  };

  const registerUndoDeletedPallet = useCallback((deletedPal) => {
    if (!deletedPal) return;
    if (undoTimerRef.current) clearTimeout(undoTimerRef.current);
    setUndoDelete({ pallet: deletedPal, id: Date.now() });
    undoTimerRef.current = setTimeout(() => {
      setUndoDelete(null);
      undoTimerRef.current = null;
    }, 8000);
  }, []);

  const handleConfirmPalletAction = async ({ opType, expectedRowVersion, payload }) => {
    const targetPalletSnap = activeBundle?.pallets?.find((p) => p.id === payload.pallet_id) || null;
    const deletedSnapshot = opType === 'DEPLETE' ? targetPalletSnap : null;

    const applyOptimisticUpdate = (bundle) => {
      const nextPallets = bundle.pallets
        .map((p) => {
          if (p.id !== payload.pallet_id) return p;
          const nextQty =
            opType === 'CONSUMPTION'
              ? Math.max(0, Number(p.qty) - Number(payload.consume_qty || 0))
              : opType === 'DEPLETE'
                ? 0
                : Number(payload.new_qty ?? 0);
          return {
            ...p,
            qty: nextQty,
            unit_weight: payload.unit_weight ? Number(payload.unit_weight) : p.unit_weight,
            status: nextQty <= 0 ? 'depleted' : nextQty < Number(p.nominal_qty || nextQty) ? 'partial' : 'full'
          };
        })
        .filter((p) => p.status !== 'depleted' && Number(p.qty || 0) > 0);
      return { ...bundle, pallets: nextPallets };
    };

    if (isLocalMode && activeBundle) {
      const nextBundle = applyOptimisticUpdate(activeBundle);
      setActiveBundle(nextBundle);
      syncWarehouseToLegacyBridge(nextBundle);
      if (deletedSnapshot) {
        registerUndoDeletedPallet(deletedSnapshot);
      } else {
        showToast(lang === 'es' ? '✓ Stock actualizado (Modo Local).' : '✓ Stock updated (Local Mode).');
      }
      return;
    }

    const opActionLabel =
      opType === 'DEPLETE'
        ? (lang === 'en' ? 'Empty' : 'Vaciar')
        : opType === 'CONSUMPTION'
          ? (lang === 'en' ? 'Consume' : 'Consumo')
          : (lang === 'en' ? 'Update' : 'Ajuste');
    const niceLabel = targetPalletSnap
      ? `${opActionLabel} ${targetPalletSnap.product_name} (${targetPalletSnap.col_label}${targetPalletSnap.row_label})`
      : opType;

    const res = await executePalletMutation({
      warehouseId: activeWarehouseId,
      opType,
      expectedRowVersion,
      payload,
      label: niceLabel,
      ownerUserId: user?.id || null
    });
    if (res?.status === 'QUEUED_OFFLINE') {
      if (activeBundle) {
        const nextBundle = applyOptimisticUpdate(activeBundle);
        setActiveBundle(nextBundle);
        await saveWarehouseCache(activeWarehouseId, nextBundle);
        syncWarehouseToLegacyBridge(nextBundle);
      }
      await refreshOutbox();
      if (deletedSnapshot) {
        registerUndoDeletedPallet(deletedSnapshot);
      } else {
        showToast(
          lang === 'es'
            ? '📴 Guardado en cola offline. Se sincronizará automáticamente al volver la señal.'
            : '📴 Saved to offline queue. Will sync automatically when online.'
        );
      }
    } else if (res?.status === 'CONFLICT') {
      showToast(lang === 'es' ? '⚠ Conflicto detectado: el pallet fue modificado por otro turno. Actualizando...' : '⚠ Conflict detected: pallet modified by another shift. Refreshing...');
      await reloadActiveWarehouse(activeWarehouseId);
    } else {
      if (deletedSnapshot) {
        registerUndoDeletedPallet(deletedSnapshot);
      } else {
        showToast(lang === 'es' ? '✓ Movimiento registrado en ledger.' : '✓ Movement recorded in ledger.');
      }
      await reloadActiveWarehouse(activeWarehouseId);
      loadSummary();
    }
  };

  const handleUndoDeletedPallet = async () => {
    const pal = undoDelete?.pallet;
    if (!pal) return;
    if (undoTimerRef.current) clearTimeout(undoTimerRef.current);
    setUndoDelete(null);
    try {
      await handleConfirmReception({
        sector_id: pal.sector_id,
        zone: pal.zone,
        col_id: pal.col_id,
        row_id: pal.row_id,
        col_label: pal.col_label,
        row_label: pal.row_label,
        product_id: pal.product_id,
        product_name: pal.product_name,
        lot_number: pal.lot_number,
        qty: Number(pal.qty ?? pal.quantity ?? 0),
        nominal_qty: Number(pal.nominal_qty ?? pal.capacityNominal ?? pal.qty ?? 0),
        unit: pal.unit,
        unit_weight: Number(pal.unit_weight ?? pal.unitWeight ?? 25),
        package_details: pal.package_details || '',
        notes: 'Restaurado (Deshacer 1 clic)'
      });
      showToast(
        lang === 'es'
          ? `↩ Restaurado: ${pal.product_name} en ${pal.col_label}${pal.row_label}`
          : `↩ Restored: ${pal.product_name} at ${pal.col_label}${pal.row_label}`
      );
    } catch (err) {
      showToast(`❌ ${String(err?.message || err).replace(/^[A-Z_]+:\s*/, '')}`);
    }
  };

  const handleMoveOrSwap = async ({ sourcePallet, targetPallet, toSectorId, toZone, toColId, toRowId, toColLabel, toRowLabel }) => {
    if (isLocalMode && activeBundle) {
      const nextPallets = activeBundle.pallets.map((p) => {
        if (p.id === sourcePallet.id) {
          return { ...p, zone: toZone, col_id: toColId, row_id: toRowId, col_label: toColLabel, row_label: toRowLabel };
        }
        if (targetPallet && p.id === targetPallet.id) {
          return {
            ...p,
            zone: sourcePallet.zone,
            col_id: sourcePallet.col_id,
            row_id: sourcePallet.row_id,
            col_label: sourcePallet.col_label,
            row_label: sourcePallet.row_label
          };
        }
        return p;
      });
      const nextBundle = { ...activeBundle, pallets: nextPallets };
      setActiveBundle(nextBundle);
      syncWarehouseToLegacyBridge(nextBundle);
      return;
    }

    try {
      const res = await executePalletMutation({
        warehouseId: activeWarehouseId,
        opType: targetPallet ? 'SWAP_SLOT' : 'MOVE_SLOT',
        expectedRowVersion: sourcePallet.row_version,
        payload: {
          pallet_id: sourcePallet.id,
          target_pallet_id: targetPallet?.id || null,
          to_sector_id: toSectorId,
          to_zone: toZone,
          to_col_id: toColId,
          to_row_id: toRowId,
          to_col_label: toColLabel,
          to_row_label: toRowLabel
        },
        label: targetPallet
          ? `${lang === 'en' ? 'Swap' : 'Intercambio'} ${sourcePallet.col_label}${sourcePallet.row_label} ↔ ${toColLabel}${toRowLabel}`
          : `${lang === 'en' ? 'Move' : 'Mover'} ${sourcePallet.product_name} → ${toColLabel}${toRowLabel}`,
        ownerUserId: user?.id || null
      });
      if (res?.status === 'CONFLICT') {
        showToast(res.reason === 'SLOT_OCCUPIED' ? tw('conflictSlotOccupiedToast') : tw('conflictVersionToast'));
        await reloadActiveWarehouse(activeWarehouseId);
        return;
      }
      if (res?.status === 'QUEUED_OFFLINE') {
        if (activeBundle) {
          const nextPallets = activeBundle.pallets.map((p) => {
            if (p.id === sourcePallet.id) {
              return { ...p, sector_id: toSectorId, zone: toZone, col_id: toColId, row_id: toRowId, col_label: toColLabel, row_label: toRowLabel };
            }
            if (targetPallet && p.id === targetPallet.id) {
              return {
                ...p,
                sector_id: sourcePallet.sector_id,
                zone: sourcePallet.zone,
                col_id: sourcePallet.col_id,
                row_id: sourcePallet.row_id,
                col_label: sourcePallet.col_label,
                row_label: sourcePallet.row_label
              };
            }
            return p;
          });
          const nextBundle = { ...activeBundle, pallets: nextPallets };
          setActiveBundle(nextBundle);
          await saveWarehouseCache(activeWarehouseId, nextBundle);
          syncWarehouseToLegacyBridge(nextBundle);
        }
        await refreshOutbox();
        showToast(
          lang === 'es'
            ? `📴 Movimiento guardado offline (${toColLabel}${toRowLabel}). Se sincronizará al volver la señal.`
            : `📴 Move saved offline (${toColLabel}${toRowLabel}). Will sync when back online.`
        );
        return;
      }
      await reloadActiveWarehouse(activeWarehouseId);
      showToast(
        targetPallet
          ? (lang === 'es' ? '✓ Pallets intercambiados.' : '✓ Pallets swapped.')
          : (lang === 'es' ? `✓ Pallet movido a ${toColLabel}${toRowLabel}.` : `✓ Pallet moved to ${toColLabel}${toRowLabel}.`)
      );
    } catch (err) {
      showToast(`❌ ${String(err?.message || err).replace(/^[A-Z_]+:\s*/, '')}`);
    }
  };

  const handleSaveLayout = async ({ sectorId, name, sectorType, layoutConfig, relocations }) => {
    if (isLocalMode && activeBundle) {
      const nextSectors = activeBundle.sectors.map((s) =>
        s.id === sectorId ? { ...s, name, layout_config: layoutConfig } : s
      );
      const nextPallets = activeBundle.pallets.map((p) => {
        const rel = relocations.find((r) => r.pallet_id === p.id);
        if (!rel) return p;
        return { ...p, zone: rel.to_zone, col_id: rel.to_col_id, row_id: rel.to_row_id, col_label: rel.to_col_label, row_label: rel.to_row_label };
      });
      const nextBundle = { ...activeBundle, sectors: nextSectors, pallets: nextPallets };
      setActiveBundle(nextBundle);
      syncWarehouseToLegacyBridge(nextBundle);
      return { status: 'OK' };
    }

    const res = await saveSectorLayoutCloud({
      warehouseId: activeWarehouseId,
      sectorId,
      name,
      sectorType,
      layoutConfig,
      relocations
    });
    if (res?.status === 'OK') {
      await reloadActiveWarehouse(activeWarehouseId);
    }
    return res;
  };

  const handleCreateNewSector = async () => {
    const secName = window.prompt(lang === 'es' ? 'Nombre del nuevo sector (ej. Galpón Barita):' : 'New sector name:');
    if (!secName || !secName.trim()) return;
    const isDual = window.confirm(
      lang === 'es'
        ? '¿Dividir este sector en 2 zonas (Sólidos + Líquidos)?\nAceptar = Dual | Cancelar = Lienzo Único Mixto'
        : 'Split into 2 zones (Solids + Liquids)?\nOK = Dual | Cancel = Single Mixed Canvas'
    );
    const layoutConfig = isDual
      ? { zones: { solidos: buildDefaultZoneConfig(4, 8), liquidos: buildDefaultZoneConfig(2, 6) }, cell_overrides: {} }
      : { zones: { mixto: buildDefaultZoneConfig(4, 8) }, cell_overrides: {} };

    if (isLocalMode && activeBundle) {
      const newSec = {
        id: `local_sec_${Date.now()}`,
        legacy_key: `sec_${Date.now()}`,
        name: secName.trim(),
        sector_type: isDual ? 'dual' : 'mixto',
        layout_config: layoutConfig
      };
      const nextBundle = { ...activeBundle, sectors: [...activeBundle.sectors, newSec] };
      setActiveBundle(nextBundle);
      setActiveSectorId(newSec.id);
      return;
    }

    const res = await saveSectorLayoutCloud({
      warehouseId: activeWarehouseId,
      sectorId: null,
      name: secName.trim(),
      sectorType: isDual ? 'dual' : 'mixto',
      layoutConfig
    });
    if (res?.sector_id) {
      await reloadActiveWarehouse(activeWarehouseId);
      setActiveSectorId(res.sector_id);
      showToast(lang === 'es' ? '✓ Sector creado.' : '✓ Sector created.');
    }
  };

  const handleImportLocal = async () => {
    if (!activeBundle?.warehouse || !activeBundle?.sectors?.[0]) return;
    const localPals = readLegacyLocalPallets();
    if (localPals.length === 0) return;
    showToast(lang === 'es' ? `Importando ${localPals.length} pallets a la nube...` : `Importing ${localPals.length} pallets to cloud...`);
    const res = await importLocalPalletsToCloud({
      warehouseId: activeBundle.warehouse.id,
      sector: activeBundle.sectors[0],
      catalog: activeBundle.catalog,
      localPallets: localPals
    });
    showToast(
      lang === 'es'
        ? `✓ Importados ${res.imported} pallet(s) (${res.skipped} omitidos).`
        : `✓ Imported ${res.imported} pallet(s) (${res.skipped} skipped).`
    );
    await reloadActiveWarehouse(activeBundle.warehouse.id);
    loadSummary();
  };

  const handleImportJsonFile = async (file) => {
    if (!file || !activeBundle?.warehouse || !activeSectorObj) return;
    try {
      const rawText = (await file.text()).replace(/^\uFEFF/, '');
      const parsed = JSON.parse(rawText);
      if (!parsed || !Array.isArray(parsed.pallets)) {
        showToast(lang === 'es' ? '❌ El archivo JSON no contiene una lista de pallets válida.' : '❌ Invalid JSON file (missing pallets list).');
        return;
      }

      if (isLocalMode) {
        const hasDual = Boolean(parsed.warehouseDimensions?.solidos || parsed.warehouseDimensions?.liquidos);
        const solCols = parsed.warehouseDimensions?.solidos?.columns || ['A','B','C','D','E','F','G','H','I','J','K','L'];
        const solRows = parsed.warehouseDimensions?.solidos?.rows || 6;
        const liqCols = parsed.warehouseDimensions?.liquidos?.columns || ['A','B','C','D','E','F','G','H'];
        const liqRows = parsed.warehouseDimensions?.liquidos?.rows || 6;
        const nextLayout = hasDual
          ? {
              zones: {
                solidos: {
                  row_ids: Array.from({ length: solRows }, (_, i) => ({ id: `r_${i + 1}`, label: String(i + 1), order: i + 1 })),
                  col_ids: solCols.map((c, i) => ({ id: `c_${c}`, label: c, order: i + 1 }))
                },
                liquidos: {
                  row_ids: Array.from({ length: liqRows }, (_, i) => ({ id: `r_${i + 1}`, label: String(i + 1), order: i + 1 })),
                  col_ids: liqCols.map((c, i) => ({ id: `c_${c}`, label: c, order: i + 1 }))
                }
              },
              cell_overrides: {}
            }
          : activeSectorObj.layout_config;

        const importedPals = parsed.pallets
          .filter((p) => Number(p.quantity ?? p.qty ?? 0) > 0)
          .map((p, idx) => {
            const colLabel = String(p.col || p.column || 'A').toUpperCase();
            const rowLabel = String(p.row || '1');
            const zone = hasDual ? (p.zone === 'liquidos' || p.unit === 'LT' ? 'liquidos' : 'solidos') : 'mixto';
            const cat = activeBundle.catalog.find((c) => c.name.toLowerCase() === String(p.product || '').toLowerCase());
            return {
              id: p.id || `imp_${Date.now()}_${idx}`,
              warehouse_id: LOCAL_WAREHOUSE_ID,
              sector_id: activeSectorObj.id,
              zone,
              col_id: `c_${colLabel}`,
              row_id: `r_${rowLabel}`,
              col_label: colLabel,
              row_label: rowLabel,
              product_id: cat?.id || activeBundle.catalog[0]?.id,
              product_name: p.product || p.product_name,
              lot_number: p.lot || p.lot_number || 'IMPORT-JSON',
              qty: Number(p.quantity ?? p.qty ?? 0),
              nominal_qty: Number(p.capacityNominal ?? p.nominal_qty ?? p.quantity ?? 0),
              unit: p.unit || cat?.unit || 'KG',
              unit_weight: Number(p.unitWeight ?? cat?.unit_weight ?? 25),
              status: Number(p.quantity) < Number(p.capacityNominal || p.quantity) ? 'partial' : 'full',
              row_version: 1
            };
          });

        const nextSectors = activeBundle.sectors.map((s) =>
          s.id === activeSectorObj.id ? { ...s, sector_type: hasDual ? 'dual' : s.sector_type, layout_config: nextLayout } : s
        );
        const nextBundle = { ...activeBundle, sectors: nextSectors, pallets: importedPals };
        setActiveBundle(nextBundle);
        syncWarehouseToLegacyBridge(nextBundle);
        showToast(lang === 'es' ? `✓ ${importedPals.length} pallets importados desde JSON (Modo Local).` : `✓ ${importedPals.length} pallets imported from JSON (Local Mode).`);
        return;
      }

      showToast(
        lang === 'es'
          ? `⏳ Importando ${parsed.pallets.length} pallets a "${activeBundle.warehouse.name}" en la nube...`
          : `⏳ Importing ${parsed.pallets.length} pallets to "${activeBundle.warehouse.name}" in cloud...`
      );
      const res = await importJsonWarehouseToCloud({
        warehouseId: activeBundle.warehouse.id,
        activeSector: activeSectorObj,
        catalog: activeBundle.catalog,
        existingPallets: activeBundle.pallets,
        jsonObject: parsed,
        onProgress: (done, total) => {
          showToast(lang === 'es' ? `⏳ Importando JSON: ${done}/${total} pallets...` : `⏳ Importing JSON: ${done}/${total} pallets...`);
        }
      });
      await reloadActiveWarehouse(activeBundle.warehouse.id);
      loadSummary();
      showToast(
        lang === 'es'
          ? `✓ JSON importado en la nube: ${res.imported} pallet(s) cargados (${res.skipped} omitidos/ocupados).`
          : `✓ JSON imported to cloud: ${res.imported} pallet(s) loaded (${res.skipped} skipped/occupied).`
      );
    } catch (err) {
      showToast(`❌ ${String(err?.message || err)}`);
    }
  };

  const handleExportJsonBackup = () => {
    if (!activeBundle?.warehouse) return;
    const payload = {
      plant: activeBundle.warehouse.name,
      warehouseCode: activeBundle.warehouse.code,
      version: '4.0',
      lastUpdated: new Date().toISOString(),
      sectors: activeBundle.sectors,
      pallets: activeBundle.pallets.map((p) => ({
        id: p.id,
        sectorId: p.sector_id,
        zone: p.zone,
        col: p.col_label,
        row: Number(p.row_label) || p.row_label,
        product: p.product_name,
        lot: p.lot_number,
        quantity: Number(p.qty || 0),
        capacityNominal: Number(p.nominal_qty || p.qty || 0),
        unit: p.unit,
        unitWeight: Number(p.unit_weight || 25),
        packageDetails: p.package_details || '',
        status: p.status
      }))
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    try {
      const a = document.createElement('a');
      a.href = url;
      a.download = `Baroid_${activeBundle.warehouse.code || 'WH'}_Backup_${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      showToast(lang === 'es' ? '📥 Respaldo JSON descargado.' : '📥 JSON backup downloaded.');
    } finally {
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    }
  };

  const handleSaveBariteSilos = async (nextSilos) => {
    if (!activeBundle?.warehouse) return;
    const cleanSilos = Array.isArray(nextSilos) ? nextSilos : [];
    const nextWarehouse = {
      ...activeBundle.warehouse,
      metadata: { ...(activeBundle.warehouse.metadata || {}), barite_silos: cleanSilos }
    };
    const nextBundle = { ...activeBundle, warehouse: nextWarehouse };
    setActiveBundle(nextBundle);
    syncWarehouseToLegacyBridge(nextBundle);

    if (isLocalMode) {
      showToast(lang === 'es' ? '✓ Silos de barita actualizados (Modo Local).' : '✓ Barite silos updated (Local Mode).');
      return;
    }

    try {
      const res = await saveWarehouseBariteSilosCloud(activeBundle.warehouse.id, cleanSilos, user?.id || null);
      await saveWarehouseCache(activeBundle.warehouse.id, nextBundle);
      if (res?.status === 'QUEUED_OFFLINE') {
        await refreshOutbox();
        showToast(
          lang === 'es'
            ? '📴 Silos de barita guardados offline. Se subirán automáticamente al volver la señal.'
            : '📴 Barite silos saved offline. Will sync automatically when back online.'
        );
      } else {
        showToast(lang === 'es' ? '✓ Silos de barita guardados y sincronizados con Conciliación.' : '✓ Barite silos saved & synced to Conciliation.');
      }
    } catch (err) {
      showToast(`❌ ${String(err?.message || err).replace(/^[A-Z_]+:\s*/, '')}`);
      await reloadActiveWarehouse(activeBundle.warehouse.id);
    }
  };

  const handleManualSync = async () => {
    if (syncingOutbox) return;
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      showToast(
        lang === 'es'
          ? 'Sin conexión a internet. Los cambios permanecen seguros en la cola local.'
          : 'No internet connection. Changes remain safely queued locally.'
      );
      return;
    }
    setSyncingOutbox(true);
    try {
      const res = await drainOfflineOutbox(user?.id || null);
      await refreshOutbox();
      if (activeWarehouseId) await reloadActiveWarehouse(activeWarehouseId);
      loadSummary();
      showToast(
        lang === 'es'
          ? `Sincronizado (${res.synced} enviados, ${res.remaining} pendientes).`
          : `Synced (${res.synced} sent, ${res.remaining} pending).`
      );
    } finally {
      setSyncingOutbox(false);
    }
  };

  const handleDiscardOutboxItem = async (clientRequestId) => {
    await discardOutboxMutation(clientRequestId);
    await refreshOutbox();
    if (activeWarehouseId) await reloadActiveWarehouse(activeWarehouseId);
    showToast(lang === 'es' ? 'Cambio descartado de la cola.' : 'Queued change discarded.');
  };

  const handleRetryOutboxItem = async (clientRequestId) => {
    setSyncingOutbox(true);
    try {
      await retryOutboxConflict(clientRequestId, user?.id || null);
      await refreshOutbox();
      if (activeWarehouseId) await reloadActiveWarehouse(activeWarehouseId);
    } finally {
      setSyncingOutbox(false);
    }
  };

  // Loading & Auth Gate
  if (!authReady) {
    return (
      <div className="min-h-[60vh] flex items-center justify-center">
        <div className="text-sm font-black uppercase tracking-widest text-zinc-400 animate-pulse">
          {tw('loadingLabel')}
        </div>
      </div>
    );
  }

  if (!user && !isLocalMode) {
    return (
      <AuthScreen
        lang={lang}
        onSuccess={() => {
          setIsLocalMode(false);
          setActiveView('command');
        }}
        onContinueLocal={() => setIsLocalMode(true)}
      />
    );
  }

  // Site Type Chromatic Top Band (ERR-07)
  const siteBandColor =
    activeBundle?.warehouse?.warehouse_type === 'plant'
      ? 'bg-halliburton-red'
      : activeBundle?.warehouse?.warehouse_type === 'rig'
        ? 'bg-blue-600'
        : 'bg-amber-500';

  const activeSectorObj =
    activeBundle?.sectors?.find((s) => s.id === activeSectorId) || activeBundle?.sectors?.[0] || null;

  return (
    <div className="space-y-4 text-left font-sans">
      {/* Toast Deshacer Eliminación en 1 clic (8 segundos de seguridad sin popups) */}
      {undoDelete ? (
        <div className="fixed bottom-20 right-3 lg:bottom-6 lg:right-6 z-50 flex items-center gap-3 px-4 py-3 rounded-2xl bg-zinc-900 text-white shadow-2xl border-l-4 border-amber-400 animate-modal-in max-w-[92vw]">
          <Icon name="trash-2" size={16} className="text-amber-400 shrink-0" />
          <span className="text-xs font-bold">
            {lang === 'es'
              ? `Eliminado ${undoDelete.pallet.col_label}${undoDelete.pallet.row_label} (${undoDelete.pallet.product_name})`
              : `Deleted ${undoDelete.pallet.col_label}${undoDelete.pallet.row_label} (${undoDelete.pallet.product_name})`}
          </span>
          <button
            type="button"
            onClick={handleUndoDeletedPallet}
            className="px-3 py-1.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-black uppercase tracking-wider shrink-0 transition-all"
          >
            {lang === 'es' ? 'Deshacer' : 'Undo'}
          </button>
          <button
            type="button"
            onClick={() => {
              if (undoTimerRef.current) clearTimeout(undoTimerRef.current);
              setUndoDelete(null);
            }}
            className="p-1 text-zinc-400 hover:text-white"
          >
            <Icon name="x" size={14} />
          </button>
        </div>
      ) : toastMsg ? (
        <div className="fixed bottom-20 right-3 lg:bottom-6 lg:right-6 z-50 flex items-center gap-3 px-4 py-3 rounded-2xl bg-zinc-900 text-white shadow-2xl border-l-4 border-halliburton-red animate-modal-in max-w-[92vw]">
          <Icon name="info" size={16} className="text-halliburton-red shrink-0" />
          <span className="text-xs font-bold">{toastMsg.text}</span>
        </div>
      ) : null}

      {/* Compact Unified Shell Header (Preserves Baroid Home 2026 visual language) */}
      <div className="bg-white dark:bg-[#151c2c] rounded-3xl border border-zinc-200 dark:border-slate-800 shadow-sm overflow-hidden">
        <div className={`h-1 w-full ${siteBandColor}`} />

        <div className="p-3 sm:p-4 flex flex-wrap items-center justify-between gap-3">
          {/* 4-View Navigation Pills */}
          <div className="flex items-center gap-1 p-1 rounded-2xl bg-zinc-100 dark:bg-slate-900 border border-zinc-200 dark:border-slate-800 overflow-x-auto">
            {!isLocalMode && (
              <button
                type="button"
                onClick={() => setActiveView('command')}
                className={`px-3.5 py-2 rounded-xl text-xs font-black uppercase tracking-wider whitespace-nowrap flex items-center gap-1.5 transition-all ${
                  activeView === 'command' ? 'bg-halliburton-red text-white shadow' : 'text-zinc-600 dark:text-slate-400 hover:text-zinc-900 dark:hover:text-white'
                }`}
              >
                <Icon name="layout-grid" size={14} />
                <span>{tw('tabCommandCenter')}</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => setActiveView('map')}
              className={`px-3.5 py-2 rounded-xl text-xs font-black uppercase tracking-wider whitespace-nowrap flex items-center gap-1.5 transition-all ${
                activeView === 'map' ? 'bg-halliburton-red text-white shadow' : 'text-zinc-600 dark:text-slate-400 hover:text-zinc-900 dark:hover:text-white'
              }`}
            >
              <Icon name="map" size={14} />
              <span>{tw('tabWarehouseMap')}</span>
            </button>
            {!isLocalMode && (
              <button
                type="button"
                onClick={() => setActiveView('lots')}
                className={`px-3.5 py-2 rounded-xl text-xs font-black uppercase tracking-wider whitespace-nowrap flex items-center gap-1.5 transition-all ${
                  activeView === 'lots' ? 'bg-halliburton-red text-white shadow' : 'text-zinc-600 dark:text-slate-400 hover:text-zinc-900 dark:hover:text-white'
                }`}
              >
                <Icon name="search" size={14} />
                <span>{tw('tabLotTrace')}</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => setActiveView('builder')}
              className={`px-3.5 py-2 rounded-xl text-xs font-black uppercase tracking-wider whitespace-nowrap flex items-center gap-1.5 transition-all ${
                activeView === 'builder' ? 'bg-halliburton-red text-white shadow' : 'text-zinc-600 dark:text-slate-400 hover:text-zinc-900 dark:hover:text-white'
              }`}
            >
              <Icon name="sliders" size={14} />
              <span>{tw('tabBuilder')}</span>
            </button>
          </div>

          {/* Right Controls: Warehouse Switcher, Sync Status, Presence, Quick Operator Switch, ES/EN, Dark */}
          <div className="flex items-center gap-2 flex-wrap">
            {/* Warehouse Switcher */}
            {!isLocalMode && summary.warehouses?.length > 0 && (
              <select
                value={activeWarehouseId}
                onChange={(e) => {
                  setActiveWarehouseId(e.target.value);
                  setActiveView('map');
                }}
                className="min-h-[38px] px-3 rounded-xl bg-zinc-100 dark:bg-slate-900 border border-zinc-200 dark:border-slate-700 text-xs font-black text-zinc-900 dark:text-white max-w-[220px]"
              >
                {summary.warehouses.map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.name} ({w.code})
                  </option>
                ))}
              </select>
            )}

            {/* Live / Offline / Read-Only Badges */}
            {isLocalMode ? (
              <button
                type="button"
                onClick={() => setIsLocalMode(false)}
                className="px-3 py-1.5 rounded-xl bg-amber-100 dark:bg-amber-950/50 border border-amber-300 text-amber-800 dark:text-amber-300 text-[11px] font-black uppercase flex items-center gap-1.5"
              >
                <Icon name="wifi-off" size={12} />
                <span>{tw('localModeBadge')} · {tw('loginTab')}</span>
              </button>
            ) : (
              <>
                {/* Sync Status & Interactive Offline Queue Popover */}
                <div className="relative" ref={outboxPopoverRef}>
                  <button
                    type="button"
                    onClick={() => {
                      if (outboxItems.length > 0 || syncStatus === 'offline') {
                        setShowOutboxPopover((v) => !v);
                      } else {
                        handleManualSync();
                      }
                    }}
                    className={`px-2.5 py-1.5 rounded-xl border text-[11px] font-black uppercase flex items-center gap-1.5 transition-all ${
                      outboxItems.length > 0 || syncStatus === 'offline'
                        ? 'bg-amber-50 dark:bg-amber-950/40 border-amber-300 text-amber-700 dark:text-amber-300 shadow-sm'
                        : 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300'
                    }`}
                    title={tw('syncNowBtn')}
                  >
                    <span
                      className={`w-2 h-2 rounded-full ${
                        syncingOutbox
                          ? 'bg-sky-500 animate-ping'
                          : outboxItems.length > 0 || syncStatus === 'offline'
                            ? 'bg-amber-500 animate-pulse'
                            : 'bg-emerald-500 animate-ping'
                      }`}
                    />
                    <span>
                      {syncingOutbox
                        ? (lang === 'en' ? 'Syncing...' : 'Sincronizando...')
                        : outboxItems.length > 0
                          ? tw('pendingSync', { count: outboxItems.length })
                          : syncStatus === 'offline'
                            ? tw('offlineBadge')
                            : tw('liveBadge')}
                    </span>
                  </button>

                  {showOutboxPopover && (
                    <div className="absolute right-0 mt-2 w-80 max-w-[calc(100vw-2rem)] rounded-2xl bg-white dark:bg-[#151c2c] border border-zinc-200 dark:border-slate-700 shadow-2xl p-3.5 z-50 space-y-3">
                      <div className="flex items-center justify-between gap-2 pb-2 border-b border-zinc-100 dark:border-slate-800">
                        <div>
                          <div className="text-xs font-black uppercase tracking-wider text-zinc-900 dark:text-white flex items-center gap-1.5">
                            <Icon name={syncStatus === 'offline' ? 'wifi-off' : 'refresh-cw'} size={13} className="text-amber-500" />
                            <span>{lang === 'en' ? 'Field Offline Queue' : 'Cola de Sincronización'}</span>
                          </div>
                          <p className="text-[10px] font-bold text-zinc-400">
                            {syncStatus === 'offline'
                              ? (lang === 'en' ? 'No signal — working offline safely' : 'Sin señal — trabajando offline seguro')
                              : (lang === 'en' ? 'Online — ready to upload' : 'En línea — listo para subir')}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={handleManualSync}
                          disabled={syncingOutbox || syncStatus === 'offline'}
                          className="px-2.5 py-1.5 rounded-xl bg-halliburton-red hover:bg-red-700 disabled:opacity-40 text-white text-[10px] font-black uppercase tracking-wider"
                        >
                          {tw('syncNowBtn')}
                        </button>
                      </div>

                      {outboxItems.length === 0 ? (
                        <p className="text-xs font-bold text-zinc-500 dark:text-slate-400 py-2 text-center">
                          {lang === 'en' ? 'No pending changes queued.' : 'No hay cambios pendientes en cola.'}
                        </p>
                      ) : (
                        <div className="max-h-56 overflow-y-auto custom-scrollbar space-y-1.5">
                          {outboxItems.map((m) => (
                            <div
                              key={m.client_request_id}
                              className={`p-2.5 rounded-xl border text-xs flex items-start justify-between gap-2 ${
                                m.status === 'conflict'
                                  ? 'bg-red-50 dark:bg-red-950/30 border-red-200 dark:border-red-800'
                                  : 'bg-zinc-50 dark:bg-slate-900/70 border-zinc-200 dark:border-slate-800'
                              }`}
                            >
                              <div className="min-w-0">
                                <div className="font-black text-zinc-900 dark:text-white truncate">{m.label}</div>
                                <div className="text-[10px] font-bold text-zinc-400">
                                  {new Date(m.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                                  {' · '}
                                  <span className={m.status === 'conflict' ? 'text-red-500 uppercase' : 'text-amber-600 dark:text-amber-400 uppercase'}>
                                    {m.status === 'conflict'
                                      ? (lang === 'en' ? 'Conflict' : 'Conflicto')
                                      : (lang === 'en' ? 'Pending' : 'Pendiente')}
                                  </span>
                                </div>
                                {m.conflict_detail?.reason && (
                                  <div className="text-[10px] text-red-600 dark:text-red-400 font-semibold mt-0.5 break-words">
                                    {m.conflict_detail.reason}
                                  </div>
                                )}
                              </div>
                              <div className="flex items-center gap-1 shrink-0">
                                {m.status === 'conflict' && (
                                  <button
                                    type="button"
                                    onClick={() => handleRetryOutboxItem(m.client_request_id)}
                                    className="p-1.5 rounded-lg bg-white dark:bg-slate-800 border border-zinc-200 dark:border-slate-700 text-zinc-700 dark:text-slate-200 hover:text-halliburton-red"
                                    title={lang === 'en' ? 'Retry' : 'Reintentar'}
                                  >
                                    <Icon name="refresh-cw" size={11} />
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() => handleDiscardOutboxItem(m.client_request_id)}
                                  className="p-1.5 rounded-lg text-zinc-400 hover:text-red-500"
                                  title={lang === 'en' ? 'Discard' : 'Descartar'}
                                >
                                  <Icon name="trash-2" size={11} />
                                </button>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>

                {!canEdit && (
                  <span className="px-2.5 py-1.5 rounded-xl bg-sky-50 dark:bg-sky-950/40 border border-sky-200 dark:border-sky-800 text-sky-700 dark:text-sky-300 text-[11px] font-black uppercase flex items-center gap-1">
                    <Icon name="eye" size={12} />
                    <span>{tw('readOnlyBadge')}</span>
                  </span>
                )}

                {/* Live Presence Avatars + Interactive Who's Online Popover */}
                {presenceUsers.length > 0 && (
                  <div className="relative" ref={presencePopoverRef}>
                    <button
                      type="button"
                      onClick={() => setShowPresencePopover((v) => !v)}
                      className="flex items-center gap-1.5 px-2 py-1 rounded-xl bg-zinc-100 hover:bg-zinc-200 dark:bg-slate-800 dark:hover:bg-slate-700 border border-zinc-200 dark:border-slate-700 transition-colors"
                      title={lang === 'en' ? 'Connected users in this warehouse' : 'Usuarios conectados en este almacén'}
                    >
                      <div className="flex -space-x-1.5">
                        {presenceUsers.slice(0, 4).map((u) => (
                          <div
                            key={u.userId}
                            className={`w-6 h-6 rounded-full border-2 border-white dark:border-slate-900 text-[9.5px] font-black text-white flex items-center justify-center shadow ${
                              u.editingSlot ? 'ring-2 ring-sky-400' : ''
                            }`}
                            style={{ backgroundColor: u.color || '#CC0000' }}
                          >
                            {u.initials}
                          </div>
                        ))}
                      </div>
                      <span className="text-[10px] font-black text-zinc-600 dark:text-slate-300 pr-0.5">
                        {presenceUsers.length}
                      </span>
                    </button>

                    {showPresencePopover && (
                      <div className="absolute right-0 mt-2 w-72 max-w-[calc(100vw-2rem)] rounded-2xl bg-white dark:bg-[#151c2c] border border-zinc-200 dark:border-slate-700 shadow-2xl p-3 z-50 space-y-2">
                        <div className="text-[10px] font-black uppercase tracking-wider text-zinc-400 px-1 flex items-center justify-between">
                          <span>{lang === 'en' ? 'Connected now' : 'Conectados ahora'}</span>
                          <span className="text-emerald-600 dark:text-emerald-400">● {presenceUsers.length}</span>
                        </div>
                        <div className="space-y-1.5 max-h-56 overflow-y-auto custom-scrollbar">
                          {presenceUsers.map((u) => {
                            const isMe = u.userId === user?.id;
                            return (
                              <div
                                key={u.userId}
                                className="flex items-center justify-between gap-2 p-2 rounded-xl bg-zinc-50 dark:bg-slate-900/70 border border-zinc-100 dark:border-slate-800"
                              >
                                <div className="flex items-center gap-2 min-w-0">
                                  <span
                                    className="w-7 h-7 rounded-full text-[10px] font-black text-white flex items-center justify-center shrink-0 shadow-sm"
                                    style={{ backgroundColor: u.color || '#CC0000' }}
                                  >
                                    {u.initials}
                                  </span>
                                  <div className="min-w-0">
                                    <div className="text-xs font-black text-zinc-900 dark:text-white truncate">
                                      {u.name}{' '}
                                      {isMe && (
                                        <span className="text-[10px] font-bold text-zinc-400">
                                          ({lang === 'en' ? 'You' : 'Tú'})
                                        </span>
                                      )}
                                    </div>
                                    <div className="text-[10px] font-bold">
                                      {u.editingSlot ? (
                                        <span className="text-sky-600 dark:text-sky-400">
                                          ✏️ {lang === 'en' ? 'Editing' : 'Editando'} {u.editingSlotLabel || u.editingSlot.split(':').slice(1).join('')}
                                        </span>
                                      ) : (
                                        <span className="text-zinc-400">
                                          {lang === 'en' ? 'Viewing map' : 'Viendo mapa'}
                                        </span>
                                      )}
                                    </div>
                                  </div>
                                </div>
                                <span className="text-[9px] font-black uppercase px-1.5 py-0.5 rounded-md bg-zinc-200/80 dark:bg-slate-800 text-zinc-600 dark:text-slate-300 shrink-0">
                                  {u.role}
                                </span>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {/* Super Admin Master Badge */}
                {profile?.global_role === 'super_admin' && (
                  <span
                    className="px-2.5 py-1.5 rounded-xl bg-zinc-900 dark:bg-white text-white dark:text-zinc-900 text-[10px] font-black uppercase tracking-wider flex items-center gap-1 shadow-sm"
                    title={lang === 'es' ? 'Acceso Maestro a todos los almacenes y códigos' : 'Master Access to all warehouses and codes'}
                  >
                    <Icon name="shield-check" size={12} className="text-halliburton-red" />
                    <span>SUPER ADMIN</span>
                  </span>
                )}

                {/* Quick Operator Switch & Sign Out */}
                {profile && (
                  <button
                    type="button"
                    onClick={() => setShowSwitchOperator(true)}
                    className="px-2.5 py-1.5 rounded-xl bg-zinc-100 hover:bg-zinc-200 dark:bg-slate-800 text-xs font-black text-zinc-800 dark:text-slate-200 flex items-center gap-1.5"
                    title={tw('switchOperatorTitle')}
                  >
                    <span
                      className="w-5 h-5 rounded-full text-[9px] text-white flex items-center justify-center"
                      style={{ backgroundColor: profile.avatar_color || '#CC0000' }}
                    >
                      {profile.initials}
                    </span>
                    <span className="hidden sm:inline max-w-[100px] truncate">{profile.first_name}</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={async () => {
                    await rtRef.current?.disconnect();
                    setPresenceUsers([]);
                    await signOutOperator();
                    localStorage.removeItem('baroid_active_wh_id');
                    setActiveWarehouseId('');
                    setActiveBundle(null);
                    setSummary({ warehouses: [], product_matrix: [], total_in_transit: 0 });
                  }}
                  className="p-2 rounded-xl bg-zinc-100 hover:bg-red-50 dark:bg-slate-800 text-zinc-500 hover:text-halliburton-red"
                  title={tw('signOutBtn')}
                >
                  <Icon name="log-out" size={14} />
                </button>
              </>
            )}

            {/* ES / EN & Dark Mode */}
            {setLang && (
              <button
                type="button"
                onClick={() => setLang(lang === 'es' ? 'en' : 'es')}
                className="flex items-center gap-1 px-2.5 py-1.5 bg-zinc-100 hover:bg-zinc-200 dark:bg-slate-800 text-zinc-700 dark:text-zinc-200 rounded-xl text-xs font-black uppercase"
              >
                <Icon name="globe" size={13} className="text-halliburton-red" />
                <span>{lang.toUpperCase()}</span>
              </button>
            )}
            {setDarkMode && (
              <button
                type="button"
                onClick={() => setDarkMode(!darkMode)}
                className="p-2 bg-zinc-100 hover:bg-zinc-200 dark:bg-slate-800 text-zinc-600 dark:text-zinc-300 rounded-xl"
              >
                <Icon name={darkMode ? 'sun' : 'moon'} size={14} />
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Active View Body */}
      {activeView === 'command' && !isLocalMode && (
        <CommandCenterView
          summary={summary}
          loading={summaryLoading}
          localLegacyCount={localLegacyCount}
          onOpenWarehouse={(whId, filterTxt = '') => {
            setActiveWarehouseId(whId);
            setMapFilterInit(filterTxt);
            setActiveView('map');
          }}
          onOpenJoinModal={() => setShowJoinModal(true)}
          onOpenNewWarehouse={() => setShowNewWizard(true)}
          onOpenShareModal={(wh) => setShareTargetWh(wh)}
          onImportLocalToActive={handleImportLocal}
          onJumpToLotTrace={(q) => {
            setLotTraceInit(q || '');
            setActiveView('lots');
          }}
          onRefresh={loadSummary}
          lang={lang}
        />
      )}

      {activeView === 'map' && (
        activeBundle ? (
          <WarehouseMapView
            warehouse={activeBundle.warehouse}
            sectors={activeBundle.sectors}
            activeSectorId={activeSectorId}
            onSelectSector={setActiveSectorId}
            pallets={activeBundle.pallets}
            catalog={activeBundle.catalog}
            canEdit={canEdit}
            canEditStructure={canEditStructure}
            presenceUsers={presenceUsers}
            currentUserId={user?.id || null}
            onSetEditingSlot={setEditingSlotPresence}
            incomingCount={activeBundle.incomingTransfers?.length || 0}
            initialFilterText={mapFilterInit}
            onOpenReception={openReceptionModal}
            onOpenPalletAction={openPalletModal}
            onOpenTransfer={null}
            onOpenIncoming={null}
            onOpenBuilder={() => setActiveView('builder')}
            onOpenShare={!isLocalMode ? () => setShareTargetWh(activeBundle.warehouse) : null}
            onImportJsonFile={handleImportJsonFile}
            onExportJsonBackup={handleExportJsonBackup}
            onPastePallet={handleConfirmReception}
            onQuickDepletePallet={(pal) =>
              handleConfirmPalletAction({
                opType: 'DEPLETE',
                expectedRowVersion: pal.row_version ?? null,
                payload: {
                  pallet_id: pal.id,
                  reason_code: 'VACIAR_CONSUMO',
                  notes: 'Vaciado rápido desde mapa'
                }
              })
            }
            onMoveOrSwapPallet={handleMoveOrSwap}
            onSaveBariteSilos={handleSaveBariteSilos}
            onJumpToLotTrace={!isLocalMode ? (lot) => { setLotTraceInit(lot); setActiveView('lots'); } : null}
            onToast={showToast}
            lang={lang}
          />
        ) : (
          <div className="bg-white dark:bg-[#151c2c] p-10 rounded-3xl border border-zinc-200 dark:border-slate-800 text-center space-y-3">
            <p className="text-sm font-bold text-zinc-500">{tw('emptyWarehousesDesc')}</p>
            <div className="flex justify-center gap-2">
              <button type="button" onClick={() => setShowNewWizard(true)} className="px-4 py-2.5 btn-primary rounded-xl text-xs font-black uppercase">
                {tw('newWarehouseBtn')}
              </button>
              <button type="button" onClick={() => setShowJoinModal(true)} className="px-4 py-2.5 rounded-xl bg-zinc-900 text-white text-xs font-black uppercase">
                {tw('joinWithPasscodeBtn')}
              </button>
            </div>
          </div>
        )
      )}

      {activeView === 'lots' && !isLocalMode && (
        <LotTraceabilityView
          initialQuery={lotTraceInit}
          onJumpToWarehouse={(whId, lot) => {
            setActiveWarehouseId(whId);
            setMapFilterInit(lot || '');
            setActiveView('map');
          }}
          lang={lang}
        />
      )}

      {activeView === 'builder' && (
        <WarehouseBuilderView
          warehouse={activeBundle?.warehouse}
          sector={activeSectorObj}
          pallets={activeBundle?.pallets || []}
          canEditStructure={canEditStructure}
          onSaveLayout={handleSaveLayout}
          onCreateSector={handleCreateNewSector}
          onToast={showToast}
          lang={lang}
        />
      )}

      {/* Modals */}
      <JoinWarehouseModal
        isOpen={showJoinModal}
        onClose={() => setShowJoinModal(false)}
        onJoined={async (res) => {
          showToast(tw('joinSuccess', { name: res.name, role: res.role }));
          await loadSummary();
          setActiveWarehouseId(res.warehouse_id);
          await reloadActiveWarehouse(res.warehouse_id);
          setActiveView('map');
        }}
        lang={lang}
      />

      <NewWarehouseWizard
        isOpen={showNewWizard}
        onClose={() => setShowNewWizard(false)}
        onCreated={async (res) => {
          await loadSummary();
          setActiveWarehouseId(res.id);
          await reloadActiveWarehouse(res.id);
          setActiveView('map');
        }}
        onToast={showToast}
        lang={lang}
      />

      <SharePermissionsModal
        isOpen={Boolean(shareTargetWh)}
        onClose={() => setShareTargetWh(null)}
        warehouse={shareTargetWh}
        onToast={showToast}
        onUpdated={() => {
          loadSummary();
          reloadActiveWarehouse(activeWarehouseId);
        }}
        lang={lang}
      />

      <ReceptionModal
        isOpen={Boolean(receptionSlot)}
        onClose={closeReceptionModal}
        onConfirm={handleConfirmReception}
        warehouse={activeBundle?.warehouse}
        sector={activeSectorObj}
        targetSlot={receptionSlot}
        catalog={activeBundle?.catalog || []}
        existingPallets={activeBundle?.pallets || []}
        editingBy={
          receptionSlot
            ? presenceUsers.find(
                (u) =>
                  u.userId !== user?.id &&
                  u.editingSlot === `${receptionSlot.zone}:${receptionSlot.colId}:${receptionSlot.rowId}`
              ) || null
            : null
        }
        onCatalogAdded={(newProd) =>
          setActiveBundle((prev) => (prev ? { ...prev, catalog: [...prev.catalog, newProd] } : prev))
        }
        lang={lang}
      />

      <PalletActionModal
        isOpen={Boolean(actionPallet)}
        onClose={closePalletModal}
        onConfirm={handleConfirmPalletAction}
        pallet={actionPallet}
        livePallet={
          actionPallet && activeBundle?.pallets
            ? activeBundle.pallets.find((p) => p.id === actionPallet.id) || null
            : null
        }
        palletRemoved={Boolean(
          actionPallet &&
            activeBundle?.pallets &&
            !activeBundle.pallets.some((p) => p.id === actionPallet.id)
        )}
        canEdit={canEdit}
        editingBy={
          actionPallet
            ? presenceUsers.find(
                (u) =>
                  u.userId !== user?.id &&
                  u.editingSlot === `${actionPallet.zone}:${actionPallet.col_id}:${actionPallet.row_id}`
              ) || null
            : null
        }
        lang={lang}
      />

      <TransferModal
        isOpen={Boolean(transferPallet)}
        onClose={() => setTransferPallet(null)}
        onDispatched={async (res) => {
          showToast(`🚚 ${res.transfer_code} — IN TRANSIT`);
          await reloadActiveWarehouse(activeWarehouseId);
          loadSummary();
        }}
        sourceWarehouse={activeBundle?.warehouse}
        warehouses={summary.warehouses || []}
        pallet={transferPallet}
        lang={lang}
      />

      <IncomingTransfersModal
        isOpen={showIncomingModal}
        onClose={() => setShowIncomingModal(false)}
        transfers={activeBundle?.incomingTransfers || []}
        sectors={activeBundle?.sectors || []}
        pallets={activeBundle?.pallets || []}
        catalog={activeBundle?.catalog || []}
        canEdit={canEdit}
        onProcessed={async (msg) => {
          showToast(msg);
          await reloadActiveWarehouse(activeWarehouseId);
          loadSummary();
        }}
        lang={lang}
      />

      {showSwitchOperator && (
        <AuthScreen
          lang={lang}
          isSwitchMode
          onClose={() => setShowSwitchOperator(false)}
          onSuccess={async () => {
            setShowSwitchOperator(false);
            await rtRef.current?.disconnect();
            setPresenceUsers([]);
            localStorage.removeItem('baroid_active_wh_id');
            setActiveWarehouseId('');
            setActiveBundle(null);
            setActiveView('command');
            showToast(lang === 'es' ? '✓ Operador de turno actualizado.' : '✓ Shift operator switched.');
            loadSummary();
          }}
        />
      )}
    </div>
  );
};

export default WarehouseLotsSystem;
