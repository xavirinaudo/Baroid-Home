import { supabase } from './supabaseClient';

/**
 * Bus Realtime optimizado para múltiples pestañas y turnos de 12 horas:
 * - Usa BroadcastChannel + Web Locks API (cuando está disponible) para mantener 1 sola
 *   conexión WebSocket Supabase Realtime por navegador (protege el cupo de 500 conexiones).
 * - Emite Presence (`editing_slot`) exclusivamente en eventos discretos (modal open/close,
 *   drag start/end) con throttle >= 500ms y auto-expiración de 60s (nunca en mousemove/dragOver).
 * - Maneja `visibilitychange` (renueva JWT y dispara delta catch-up tras suspensión de pestaña).
 */

const CHANNEL_BUS_NAME = 'baroid_realtime_bus_v1';

export class WarehouseRealtimeManager {
  constructor() {
    this.warehouseId = null;
    this.userProfile = null;
    this.channel = null;
    this.bc = typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel(CHANNEL_BUS_NAME) : null;
    this.listeners = new Set();
    this.presenceMap = new Map();
    this.currentEditingSlot = null;
    this.currentEditingLabel = null;
    this.tabSessionId = `t_${Math.random().toString(36).slice(2, 8)}`;
    this.lastPresenceEmit = 0;
    this.presenceExpiryTimer = null;
    this.idleTimer = null;
    this.status = 'idle'; // 'live' | 'connecting' | 'offline' | 'idle'
    this.isLeader = true;
    this.lockAbort = null;

    if (this.bc) {
      this.bc.onmessage = (ev) => this._handleBusMessage(ev.data);
    }

    if (typeof document !== 'undefined') {
      this._boundVisibility = () => this._handleVisibilityChange();
      document.addEventListener('visibilitychange', this._boundVisibility);
    }
    if (typeof window !== 'undefined') {
      this._boundOnline = () => this._handleOnline();
      this._boundOffline = () => this._setStatus('offline');
      window.addEventListener('online', this._boundOnline);
      window.addEventListener('offline', this._boundOffline);
    }
  }

  subscribe(listener) {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  _emit(event) {
    this.listeners.forEach((fn) => {
      try { fn(event); } catch (e) { console.warn('Realtime listener error:', e); }
    });
  }

  _setStatus(status) {
    this.status = status;
    this._emit({ type: 'STATUS', status });
  }

  _handleBusMessage(msg) {
    if (!msg || msg.warehouseId !== this.warehouseId) return;
    if (msg.kind === 'PG_EVENT') {
      this._emit(msg.event);
    } else if (msg.kind === 'PRESENCE_SYNC') {
      this._emit({ type: 'PRESENCE', users: msg.users });
    } else if (msg.kind === 'SET_EDITING_SLOT' && this.isLeader && this.channel) {
      this._trackPresence(msg.slot, msg.profile, msg.slotLabel || null);
    }
  }

  async connect(warehouseId, userProfile) {
    if (!supabase || !warehouseId || !userProfile) return;
    if (
      this.warehouseId === warehouseId &&
      this.userProfile?.id === userProfile.id &&
      this.userProfile?.currentRole === userProfile.currentRole &&
      this.channel &&
      this.status === 'live'
    ) {
      return;
    }

    await this.disconnect();
    this.warehouseId = warehouseId;
    this.userProfile = userProfile;

    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      this._setStatus('offline');
      return;
    }

    this._setStatus('connecting');
    this._resetIdleTimer();

    // Leader election por almacén para compartir socket entre pestañas del mismo navegador
    if (typeof navigator !== 'undefined' && navigator.locks && this.bc) {
      const lockName = `baroid_rt_leader_${warehouseId}`;
      const abortCtrl = new AbortController();
      this.lockAbort = abortCtrl;

      navigator.locks.request(lockName, { ifAvailable: true }, async (lock) => {
        if (!lock) {
          // Otra pestaña ya sostiene la conexión WebSocket para este almacén
          this.isLeader = false;
          this._setStatus('live');
          return;
        }
        this.isLeader = true;
        this._openSupabaseChannel(warehouseId, userProfile);
        // Sostener el lock hasta que se desconecte o cierre esta pestaña
        await new Promise((resolve) => {
          abortCtrl.signal.addEventListener('abort', resolve, { once: true });
        });
      }).catch(() => {
        this.isLeader = true;
        this._openSupabaseChannel(warehouseId, userProfile);
      });
    } else {
      this.isLeader = true;
      this._openSupabaseChannel(warehouseId, userProfile);
    }
  }

  _openSupabaseChannel(warehouseId, userProfile) {
    if (!supabase) return;
    const channelName = `wh:${warehouseId}`;

    const ch = supabase.channel(channelName, {
      config: {
        presence: { key: `${userProfile.id}:${this.tabSessionId}` }
      }
    });

    const fanoutPgEvent = (table, payload) => {
      const ev = { type: 'PG_CHANGE', table, eventType: payload.eventType, newRow: payload.new, oldRow: payload.old };
      this._emit(ev);
      if (this.bc) {
        try { this.bc.postMessage({ kind: 'PG_EVENT', warehouseId, event: ev }); } catch (e) {}
      }
    };

    ch.on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'pallets', filter: `warehouse_id=eq.${warehouseId}` },
      (payload) => fanoutPgEvent('pallets', payload)
    );

    ch.on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'warehouse_sectors', filter: `warehouse_id=eq.${warehouseId}` },
      (payload) => fanoutPgEvent('warehouse_sectors', payload)
    );

    ch.on(
      'postgres_changes',
      { event: 'UPDATE', schema: 'public', table: 'warehouses', filter: `id=eq.${warehouseId}` },
      (payload) => fanoutPgEvent('warehouses', payload)
    );

    ch.on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'warehouse_members', filter: `warehouse_id=eq.${warehouseId}` },
      (payload) => fanoutPgEvent('warehouse_members', payload)
    );

    ch.on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'stock_transfers', filter: `target_warehouse_id=eq.${warehouseId}` },
      (payload) => fanoutPgEvent('stock_transfers', payload)
    );

    ch.on('presence', { event: 'sync' }, () => {
      const state = ch.presenceState();
      const byUser = new Map();
      Object.values(state).forEach((entries) => {
        if (Array.isArray(entries) && entries.length > 0) {
          const latest = entries[entries.length - 1];
          if (!latest?.userId) return;
          // Expirar editing_slot > 65s por seguridad
          const staleSlot = latest.slotTs && (Date.now() - latest.slotTs > 65000);
          const activeSlot = staleSlot ? null : (latest.editingSlot || null);
          const activeLabel = staleSlot ? null : (latest.editingSlotLabel || null);
          const prev = byUser.get(latest.userId);
          if (!prev) {
            byUser.set(latest.userId, {
              userId: latest.userId,
              name: latest.name,
              initials: latest.initials,
              color: latest.color || '#CC0000',
              role: latest.role || 'viewer',
              editingSlot: activeSlot,
              editingSlotLabel: activeLabel,
              deviceCount: 1,
              lastSeenAt: latest.ts
            });
          } else {
            prev.deviceCount += 1;
            if (activeSlot && (!prev.editingSlot || (latest.slotTs || 0) > (prev.lastSeenAt || 0))) {
              prev.editingSlot = activeSlot;
              prev.editingSlotLabel = activeLabel;
            }
            prev.lastSeenAt = Math.max(prev.lastSeenAt || 0, latest.ts || 0);
          }
        }
      });
      const users = Array.from(byUser.values());
      this._emit({ type: 'PRESENCE', users });
      if (this.bc) {
        try { this.bc.postMessage({ kind: 'PRESENCE_SYNC', warehouseId, users }); } catch (e) {}
      }
    });

    ch.subscribe(async (status) => {
      if (status === 'SUBSCRIBED') {
        this._setStatus('live');
        await this._trackPresence(null, userProfile);
        this._emit({ type: 'RESYNC_NEEDED', warehouseId });
      } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') {
        if (typeof navigator !== 'undefined' && navigator.onLine === false) {
          this._setStatus('offline');
        } else {
          this._setStatus('connecting');
        }
      }
    });

    this.channel = ch;
  }

  async _trackPresence(editingSlot, profile, slotLabel = null) {
    if (!this.channel || !profile) return;
    try {
      await this.channel.track({
        userId: profile.id,
        name: `${profile.first_name || ''} ${profile.last_name || ''}`.trim() || 'Operador',
        initials: profile.initials || 'OP',
        color: profile.avatar_color || '#CC0000',
        role: profile.currentRole || 'viewer',
        editingSlot: editingSlot || null,
        editingSlotLabel: editingSlot ? (slotLabel || null) : null,
        slotTs: editingSlot ? Date.now() : null,
        ts: Date.now()
      });
    } catch (e) {}
  }

  /**
   * Emite editing_slot SOLO en eventos discretos (modal open/close, drag start/end)
   * con throttle >= 500ms y auto-expiración de 60s.
   */
  setEditingSlot(slotKey, slotLabel = null) {
    this._resetIdleTimer();
    const now = Date.now();
    if (slotKey === this.currentEditingSlot && now - this.lastPresenceEmit < 500) return;
    this.currentEditingSlot = slotKey;
    this.currentEditingLabel = slotLabel;
    this.lastPresenceEmit = now;

    if (this.presenceExpiryTimer) clearTimeout(this.presenceExpiryTimer);
    if (slotKey) {
      this.presenceExpiryTimer = setTimeout(() => {
        this.setEditingSlot(null, null);
      }, 60000);
    }

    if (this.isLeader && this.channel && this.userProfile) {
      this._trackPresence(slotKey, this.userProfile, slotLabel);
    } else if (this.bc && this.warehouseId) {
      try {
        this.bc.postMessage({
          kind: 'SET_EDITING_SLOT',
          warehouseId: this.warehouseId,
          slot: slotKey,
          slotLabel: slotLabel || null,
          profile: this.userProfile
        });
      } catch (e) {}
    }
  }

  _resetIdleTimer() {
    if (this.idleTimer) clearTimeout(this.idleTimer);
    // Desconexión suave tras 15 min inactivo en segundo plano para ahorrar conexiones Realtime
    this.idleTimer = setTimeout(() => {
      if (typeof document !== 'undefined' && document.hidden && this.channel) {
        this.disconnect();
      }
    }, 15 * 60 * 1000);
  }

  async _handleVisibilityChange() {
    if (typeof document === 'undefined' || document.hidden) return;
    if (!this.warehouseId || !this.userProfile || !supabase) return;
    try {
      await supabase.auth.getSession();
      if (!this.channel && this.isLeader) {
        await this.connect(this.warehouseId, this.userProfile);
      } else {
        this._emit({ type: 'RESYNC_NEEDED', warehouseId: this.warehouseId });
      }
    } catch (e) {}
  }

  async _handleOnline() {
    if (!this.warehouseId || !this.userProfile) return;
    await this.connect(this.warehouseId, this.userProfile);
    this._emit({ type: 'ONLINE_RECOVERED', warehouseId: this.warehouseId });
  }

  async disconnect() {
    if (this.presenceExpiryTimer) clearTimeout(this.presenceExpiryTimer);
    if (this.idleTimer) clearTimeout(this.idleTimer);
    if (this.lockAbort) {
      try { this.lockAbort.abort(); } catch (e) {}
      this.lockAbort = null;
    }
    if (this.channel && supabase) {
      try { await supabase.removeChannel(this.channel); } catch (e) {}
      this.channel = null;
    }
  }

  destroy() {
    this.disconnect();
    if (this.bc) {
      try { this.bc.close(); } catch (e) {}
      this.bc = null;
    }
    if (typeof document !== 'undefined' && this._boundVisibility) {
      document.removeEventListener('visibilitychange', this._boundVisibility);
    }
    if (typeof window !== 'undefined') {
      if (this._boundOnline) window.removeEventListener('online', this._boundOnline);
      if (this._boundOffline) window.removeEventListener('offline', this._boundOffline);
    }
  }
}
