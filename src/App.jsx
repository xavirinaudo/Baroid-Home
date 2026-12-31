import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import Sidebar from './components/Sidebar';
import MainContent from './components/MainContent';
import Modal from './components/Modal';
import FloatingNotes from './components/FloatingNotes';
import UpdateModal from './components/UpdateModal';
import Icon from './components/Icon';
import { INITIAL_DATA_REFINED } from './data/initialData';
import { translations, translateText } from './data/translations';
import { supabase } from './services/supabaseClient';
import { fetchMyProfile } from './services/warehouseApi';
import {
    fetchUserPreferences,
    upsertUserPreferences,
    subscribeUserPreferences,
    isProfileSyncDirty,
    getProfileSyncOwner,
    setProfileSyncOwner
} from './services/profileSync';
import {
    loadCachedHubCatalog,
    buildSeedFallbackTree,
    fetchHubCatalog,
    subscribeHubCatalog,
    createHubLink,
    updateHubLink,
    archiveHubLink,
    reportHubLinkBroken,
    createHubSector,
    updateHubSector,
    archiveHubSector,
    createHubSubsector,
    updateHubSubsector,
    archiveHubSubsector
} from './services/linksHubApi';
import { matchesSmartSearch } from './utils/smartSearch';
import {
    recordUsageHit,
    fetchTopUsagePublic,
    updateSearchGapStatus
} from './services/telemetryApi';

/* global __APP_VERSION__ */
const CURRENT_CODE_VERSION = typeof __APP_VERSION__ !== 'undefined' ? __APP_VERSION__ : 'dev';

const mergeData = (localSectors, defaultSectors) => {
    const isCustomId = (id) => {
        if (typeof id !== 'string') return false;
        return /^(sec|sub|l)_\d{10,}$/.test(id);
    };

    const merged = defaultSectors.map(defSector => {
        const userSector = localSectors.find(s => s.id === defSector.id);
        if (!userSector) return defSector;

        const defSubsectors = defSector.subsectors || [];
        const userSubsectors = userSector.subsectors || [];
        const mergedSubsectors = [];

        defSubsectors.forEach(defSub => {
            const userSub = userSubsectors.find(sub => sub.id === defSub.id);
            if (!userSub) {
                mergedSubsectors.push(defSub);
                return;
            }

            const defLinks = defSub.links || [];
            const userLinks = userSub.links || [];
            const mergedLinks = [];

            defLinks.forEach(defLink => {
                const userLink = userLinks.find(l => l.id === defLink.id);
                if (!userLink) {
                    mergedLinks.push(defLink);
                } else {
                    mergedLinks.push({
                        ...defLink,
                        isFavorite: !!userLink.isFavorite,
                        lastUsed: userLink.lastUsed || defLink.lastUsed || 0
                    });
                }
            });

            userLinks.forEach(userLink => {
                if (isCustomId(userLink.id)) {
                    mergedLinks.push(userLink);
                }
            });

            mergedSubsectors.push({
                ...defSub,
                links: mergedLinks
            });
        });

        userSubsectors.forEach(userSub => {
            if (isCustomId(userSub.id)) {
                mergedSubsectors.push(userSub);
            }
        });

        return {
            ...defSector,
            subsectors: mergedSubsectors
        };
    });

    localSectors.forEach(userSector => {
        if (isCustomId(userSector.id)) {
            merged.push(userSector);
        }
    });

    return merged;
};

const extractLegacyPersonalState = () => {
    const favIds = [];
    const lastUsed = {};
    try {
        const saved = localStorage.getItem('baroid_hub_data_v6');
        if (saved) {
            const parsed = JSON.parse(saved);
            if (Array.isArray(parsed)) {
                parsed.forEach((s) =>
                    (s.subsectors || []).forEach((sub) =>
                        (sub.links || []).forEach((l) => {
                            if (l.isFavorite) favIds.push(l.id);
                            if (l.lastUsed > 0) lastUsed[l.id] = l.lastUsed;
                        })
                    )
                );
            }
        }
    } catch (e) {}
    return { favIds, lastUsed };
};

const App = () => {
    const [lang, setLang] = useState(() => localStorage.getItem('baroid_lang') || 'es');
    const [showUpdateModal, setShowUpdateModal] = useState(false);
    const [updateInfo, setUpdateInfo] = useState(null);
    const [showUpdateBanner, setShowUpdateBanner] = useState(false);

    // CAPA GLOBAL COMPARTIDA: Catálogo de sectores, subsectores y enlaces en tiempo real (Supabase + Caché Offline)
    const [hubCatalog, setHubCatalog] = useState(() => loadCachedHubCatalog() || buildSeedFallbackTree());
    const [hubSyncSource, setHubSyncSource] = useState('cache'); // 'cloud' | 'cache' | 'offline_cache' | 'fallback'

    // CAPA PERSONAL: Favoritos (♥) y Recientes por link.id (sincronizados por perfil en user_preferences)
    const [favoriteLinkIds, setFavoriteLinkIds] = useState(() => {
        try {
            const raw = localStorage.getItem('baroid_fav_link_ids_v1');
            if (raw) {
                const parsed = JSON.parse(raw);
                if (Array.isArray(parsed)) return parsed;
            }
        } catch (e) {}
        return extractLegacyPersonalState().favIds;
    });
    const [lastUsedLinks, setLastUsedLinks] = useState(() => {
        try {
            const raw = localStorage.getItem('baroid_last_used_links_v1');
            if (raw) {
                const parsed = JSON.parse(raw);
                if (parsed && typeof parsed === 'object') return parsed;
            }
        } catch (e) {}
        return extractLegacyPersonalState().lastUsed;
    });

    // CRUCE DE DATOS: Catálogo Global + Capa Personal por link.id estable
    const sectors = useMemo(() => {
        const favSet = new Set(favoriteLinkIds);
        return hubCatalog.map((sec) => ({
            ...sec,
            name: sec.name_es || sec.name,
            subsectors: (sec.subsectors || []).map((sub) => ({
                ...sub,
                name: sub.name_es || sub.name,
                links: (sub.links || []).map((l) => ({
                    ...l,
                    name: l.name_es || l.name,
                    isFavorite: favSet.has(l.id),
                    lastUsed: lastUsedLinks[l.id] || 0
                }))
            }))
        }));
    }, [hubCatalog, favoriteLinkIds, lastUsedLinks]);

    const [activeSector, setActiveSector] = useState(() => {
        try {
            const savedSec = localStorage.getItem('baroid_active_sector_v1');
            const builtIns = ['home', 'favorites', 'calculator', 'formulation', 'inventory', 'piletas', 'warehouse'];
            if (savedSec && (builtIns.includes(savedSec) || hubCatalog.some((s) => s.id === savedSec))) {
                return savedSec;
            }
        } catch (e) {}
        return 'home';
    });
    const [topUsage, setTopUsage] = useState([]);
    const [requestedCalcTab, setRequestedCalcTab] = useState(null);
    const [searchQuery, setSearchQuery] = useState('');
    const [sidebarCollapsed, setSidebarCollapsed] = useState(() => {
        try { return localStorage.getItem('baroid_sidebar_collapsed') === 'true'; } catch (e) { return false; }
    });
    const [favCalculators, setFavCalculators] = useState(() => {
        try {
            const raw = localStorage.getItem('baroid_fav_calculators_v1');
            const parsed = raw ? JSON.parse(raw) : [];
            return Array.isArray(parsed) ? parsed : [];
        } catch (e) {
            return [];
        }
    });
    const [isEditing, setIsEditing] = useState(false);
    const [showModal, setShowModal] = useState(null);
    const [modalData, setModalData] = useState({});
    const [showNotes, setShowNotes] = useState(false);
    const [cardSize, setCardSize] = useState(() => localStorage.getItem('baroid_card_size') || 'large');
    const [darkMode, setDarkMode] = useState(() => localStorage.getItem('baroid_dark_mode') === 'true');
    const [notes, setNotes] = useState(() => localStorage.getItem('baroid_notes') || '');
    const [padRecipes, setPadRecipes] = useState(() => {
        try {
            const raw = localStorage.getItem('baroid_pad_recipes_v1');
            const parsed = raw ? JSON.parse(raw) : [];
            return Array.isArray(parsed) ? parsed : [];
        } catch (e) {
            return [];
        }
    });
    const [cloudUser, setCloudUser] = useState(null);
    const [cloudProfile, setCloudProfile] = useState(null);
    const [hubToast, setHubToast] = useState(null);
    const [profileSyncState, setProfileSyncState] = useState('local'); // 'local' | 'syncing' | 'synced' | 'offline'
    const [isAppOffline, setIsAppOffline] = useState(() =>
        typeof navigator !== 'undefined' ? navigator.onLine === false : false
    );
    const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState(false);
    const searchInputRef = useRef(null);
    const fileInputRef = useRef(null);
    const profileHydratedRef = useRef(false);
    const suppressCloudPushRef = useRef(false);
    const clientDeviceIdRef = useRef(`dev_${Math.random().toString(36).slice(2, 10)}`);
    const latestSyncPayloadRef = useRef(null);
    const pendingAuthActionRef = useRef(null);

    const showHubToast = useCallback((text) => {
        setHubToast({ text, id: Date.now() });
        setTimeout(() => {
            setHubToast((prev) => (prev && Date.now() - prev.id >= 4200 ? null : prev));
        }, 4500);
    }, []);

    const resetToDefaults = () => {
        const confirmMsg = lang === 'es'
            ? 'Se restablecerán las configuraciones de la aplicación (accesos directos, calculadoras y preferencias). Los datos de tu ALMACÉN Y LOTES NO serán borrados. ¿Deseas continuar?'
            : 'Application settings (shortcuts, calculators, and preferences) will be reset. Your WAREHOUSE & LOTS inventory will NOT be deleted. Do you want to continue?';

        if (confirm(confirmMsg)) {
            // Guardar copia integral de emergencia antes de cualquier borrado
            try {
                const fullBackup = {};
                for (let i = 0; i < localStorage.length; i++) {
                    const k = localStorage.key(i);
                    fullBackup[k] = localStorage.getItem(k);
                }
                localStorage.setItem('baroid_emergency_pre_reset_backup', JSON.stringify(fullBackup));
            } catch (e) {}

            const keysToRemove = [
                'baroid_piletas_v8',
                'baroid_fluid_systems_v4',
                'baroid_calc_tabs_v7',
                'baroid_calc_tabs_v6',
                'baroid_calc_tabs_v5',
                'baroid_calc_tabs_v4',
                'baroid_calc_tabs_v3',
                'baroid_treatment_config',
                'baroid_hub_data_v6',
                'baroid_hub_data_v5',
                'baroid_calc_tabs_v2',
                'baroid_card_size',
                'baroid_dark_mode',
                'baroid_notes',
                'baroid_active_sector_v1',
                'baroid_sidebar_collapsed',
                'baroid_fav_calculators_v1'
            ];
            keysToRemove.forEach(k => localStorage.removeItem(k));
            window.location.reload();
        }
    };

    const resetSectorsOnly = () => {
        const confirmMsg = lang === 'es' 
            ? 'Se restablecerán todos los sectores y enlaces a sus valores originales. Perderás los links y sectores personalizados que hayas creado manualmente. Tus calculadoras, piletas, notas, inventario y almacén NO se verán afectados. ¿Deseas continuar?' 
            : 'All default sectors and links will be reset. Any manually created links or sectors will be lost. Your calculators, mud pits, notes, inventory, and warehouse will NOT be affected. Do you want to continue?';
            
        if (confirm(confirmMsg)) {
            localStorage.removeItem('baroid_hub_data_v6');
            localStorage.removeItem('baroid_hub_data_v5');
            window.location.reload();
        }
    };

    // Version Checking Logic
    const handleCloseUpdateModal = () => {
        if (updateInfo && updateInfo.version) {
            localStorage.setItem('baroid_dismissed_version', updateInfo.version);
        }
        setShowUpdateModal(false);
    };

    // Check database version compared to code version & safeguard warehouse on startup
    useEffect(() => {
        const storedVersion = localStorage.getItem('baroid_app_version');
        const hasData = localStorage.getItem('baroid_hub_data_v6') || localStorage.getItem('baroid_hub_data_v5');
        
        if (hasData && storedVersion !== CURRENT_CODE_VERSION) {
            setShowUpdateBanner(true);
        } else if (!storedVersion) {
            localStorage.setItem('baroid_app_version', CURRENT_CODE_VERSION);
        }

        // El respaldo de inventario ahora corre en IndexedDB + Supabase Cloud (sin amplificación 4x en localStorage)
    }, []);

    useEffect(() => {
        // En desarrollo local no queremos alertar sobre actualizaciones
        if (typeof process !== 'undefined' && process.env?.NODE_ENV === 'development') return;

        const checkVersion = async () => {
            try {
                // Fetch from the absolute base path to avoid relative trailing-slash issues
                const response = await fetch('/Baroid-Home/version.json?t=' + Date.now());
                if (!response.ok) return;
                const data = await response.json();
                
                const dismissedVersion = localStorage.getItem('baroid_dismissed_version');
                
                // Compare fetched version directly with CURRENT_CODE_VERSION
                if (data.version && data.version !== CURRENT_CODE_VERSION && data.version !== dismissedVersion) {
                    setUpdateInfo(data);
                    setShowUpdateModal(true);
                }
            } catch (err) {
                console.error('Error checking version:', err);
            }
        };

        const timer = setTimeout(checkVersion, 2000);
        const interval = setInterval(checkVersion, 15 * 60 * 1000);
        
        return () => {
            clearTimeout(timer);
            clearInterval(interval);
        };
    }, [lang]);

    const handleUpdateApp = async () => {
        // 0. Proteger y resguardar en Multi-Ring Vault los datos de almacén y lotes antes de la actualización
        try {
            const whCandidates = [
                'lmp_warehouse_state',
                'lmp_warehouse_state_vault',
                'baroid_warehouse_backup_persistent',
                'lmp_warehouse_last_known_good'
            ];
            let whStateToSave = null;
            for (const k of whCandidates) {
                const val = localStorage.getItem(k);
                if (val && val.includes('"pallets"')) {
                    try {
                        const parsed = JSON.parse(val);
                        if (Array.isArray(parsed.pallets) && parsed.pallets.length > 0) {
                            whStateToSave = val;
                            break;
                        }
                    } catch (e) {}
                }
            }
            if (!whStateToSave) {
                whStateToSave = localStorage.getItem('lmp_warehouse_state') || localStorage.getItem('lmp_warehouse_state_vault');
            }
            if (whStateToSave) {
                localStorage.setItem('lmp_warehouse_state_vault', whStateToSave);
                localStorage.setItem('baroid_warehouse_backup_persistent', whStateToSave);
                localStorage.setItem('lmp_warehouse_last_known_good', whStateToSave);
                localStorage.setItem('lmp_warehouse_pre_update_snapshot', whStateToSave);
            }
        } catch (e) {
            console.error('Error resguardando almacén previo a update:', e);
        }

        // 1. Refrescar catálogo desde la nube / caché
        localStorage.removeItem('baroid_hub_cloud_catalog_v1');
        localStorage.setItem('baroid_app_version', CURRENT_CODE_VERSION);
        setShowUpdateBanner(false);

        // 2. Clear cache
        if ('caches' in window) {
            try {
                const cacheNames = await caches.keys();
                await Promise.all(cacheNames.map(name => caches.delete(name)));
            } catch (e) {
                console.error('Error clearing caches:', e);
            }
        }
        
        if ('serviceWorker' in navigator) {
            try {
                const registrations = await navigator.serviceWorker.getRegistrations();
                for (const registration of registrations) {
                    await registration.unregister();
                }
            } catch (e) {
                console.error('Error unregistering service worker:', e);
            }
        }
        
        // 3. Reload with cache buster
        const cacheBuster = 'v-update=' + CURRENT_CODE_VERSION;
        let cleanUrl = window.location.href;
        if (cleanUrl.includes('v-update=')) {
            cleanUrl = cleanUrl.replace(/[?&]v-update=[^&]+/g, '');
        }
        const separator = cleanUrl.includes('?') ? '&' : '?';
        window.location.href = cleanUrl + separator + cacheBuster;
    };

    const [stableLastUsed, setStableLastUsed] = useState({});

    useEffect(() => {
        const news = {};
        sectors.forEach(s => (s.subsectors || []).forEach(sub => (sub.links || []).forEach(l => {
            news[l.id] = l.lastUsed || 0;
        })));
        setStableLastUsed(news);
    }, [activeSector, searchQuery]);

    useEffect(() => {
        const handleKeyDown = (e) => {
            const tag = document.activeElement?.tagName;
            const isTyping = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || document.activeElement?.isContentEditable;
            if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
                e.preventDefault();
                searchInputRef.current?.focus();
                searchInputRef.current?.select();
                return;
            }
            if (e.key === '/' && !isTyping) {
                e.preventDefault();
                searchInputRef.current?.focus();
                return;
            }
            if (e.key === 'Escape' && searchQuery && !showModal) {
                setSearchQuery('');
            }
        };
        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [searchQuery, showModal]);

    // Protección global anti-rueda del mouse en TODOS los <input type="number"> de la app
    useEffect(() => {
        const handleGlobalWheel = () => {
            if (document.activeElement && document.activeElement.tagName === 'INPUT' && document.activeElement.type === 'number') {
                document.activeElement.blur();
            }
        };
        window.addEventListener('wheel', handleGlobalWheel, { passive: true });
        return () => window.removeEventListener('wheel', handleGlobalWheel);
    }, []);

    useEffect(() => {
        if (darkMode) document.documentElement.classList.add('dark');
        else document.documentElement.classList.remove('dark');
        localStorage.setItem('baroid_dark_mode', darkMode);
    }, [darkMode]);

    useEffect(() => {
        localStorage.setItem('baroid_card_size', cardSize);
    }, [cardSize]);

    useEffect(() => {
        localStorage.setItem('baroid_notes', notes);
    }, [notes]);

    useEffect(() => {
        localStorage.setItem('baroid_lang', lang);
        document.title = lang === 'es' ? 'BAROID HUB | Aplicación' : 'BAROID HUB | Operations App';
        document.documentElement.lang = lang;
    }, [lang]);

    useEffect(() => {
        try { localStorage.setItem('baroid_fav_link_ids_v1', JSON.stringify(favoriteLinkIds)); } catch (e) {}
    }, [favoriteLinkIds]);

    useEffect(() => {
        try { localStorage.setItem('baroid_last_used_links_v1', JSON.stringify(lastUsedLinks)); } catch (e) {}
    }, [lastUsedLinks]);

    useEffect(() => {
        try { localStorage.setItem('baroid_active_sector_v1', activeSector); } catch (e) {}
    }, [activeSector]);

    useEffect(() => {
        try { localStorage.setItem('baroid_sidebar_collapsed', String(sidebarCollapsed)); } catch (e) {}
    }, [sidebarCollapsed]);

    useEffect(() => {
        try { localStorage.setItem('baroid_fav_calculators_v1', JSON.stringify(favCalculators)); } catch (e) {}
    }, [favCalculators]);

    useEffect(() => {
        try { localStorage.setItem('baroid_pad_recipes_v1', JSON.stringify(padRecipes)); } catch (e) {}
    }, [padRecipes]);

    // Cargar catálogo global de links desde Supabase + suscripción Realtime en vivo
    const refreshHubCatalog = useCallback(async () => {
        const res = await fetchHubCatalog();
        if (Array.isArray(res?.sectors) && res.sectors.length > 0) {
            setHubCatalog(res.sectors);
            setHubSyncSource(res.source || 'cloud');
        }
        fetchTopUsagePublic(12).then((rows) => {
            if (Array.isArray(rows)) setTopUsage(rows);
        }).catch(() => {});
    }, []);

    useEffect(() => {
        refreshHubCatalog();
        const unsubHub = subscribeHubCatalog((ev) => {
            refreshHubCatalog();
            if (ev?.table === 'hub_links' && ev.newRow) {
                const row = ev.newRow;
                if (row.updated_by && row.updated_by === cloudUser?.id) return;
                const actor = row.updated_by_name || row.created_by_name || (lang === 'en' ? 'A teammate' : 'Un colega');
                const title = lang === 'en' ? (row.name_en || row.name_es) : row.name_es;
                if (ev.eventType === 'INSERT') {
                    showHubToast(lang === 'en' ? `🔗 ${actor} added "${title}"` : `🔗 ${actor} agregó "${title}"`);
                } else if (ev.eventType === 'UPDATE') {
                    if (row.archived_at) {
                        showHubToast(lang === 'en' ? `🗂 ${actor} archived "${title}"` : `🗂 ${actor} archivó "${title}"`);
                    } else if (row.health_status === 'broken_reported') {
                        showHubToast(lang === 'en' ? `🚩 ${actor} flagged "${title}" as broken` : `🚩 ${actor} reportó caído "${title}"`);
                    } else {
                        showHubToast(lang === 'en' ? `🔗 ${actor} updated "${title}"` : `🔗 ${actor} actualizó "${title}"`);
                    }
                }
            }
        });

        const onOnlineRefreshHub = () => refreshHubCatalog();
        window.addEventListener('online', onOnlineRefreshHub);
        return () => {
            unsubHub();
            window.removeEventListener('online', onOnlineRefreshHub);
        };
    }, [refreshHubCatalog, cloudUser?.id, lang, showHubToast]);

    // Mantener referencia actualizada del payload de perfil para flush inmediato al reconectar
    latestSyncPayloadRef.current = {
        notes,
        fav_calculators: favCalculators,
        pad_recipes: padRecipes,
        shortcuts_data: { v: 2, favoriteLinkIds, lastUsedLinks },
        ui_prefs: {
            darkMode,
            lang,
            cardSize,
            sidebarCollapsed,
            _src: clientDeviceIdRef.current
        }
    };

    // 1. Detectar sesión Supabase a nivel global para sincronización de perfil multidispositivo
    useEffect(() => {
        if (!supabase) return;
        let mounted = true;
        supabase.auth.getSession().then(({ data }) => {
            if (!mounted) return;
            setCloudUser(data?.session?.user || null);
        }).catch(() => {});

        const { data: sub } = supabase.auth.onAuthStateChange((_event, session) => {
            setCloudUser(session?.user || null);
        });
        return () => {
            mounted = false;
            sub?.subscription?.unsubscribe();
        };
    }, []);

    // Cargar perfil de usuario (para saber si es super_admin y mostrar nombre)
    useEffect(() => {
        if (!cloudUser?.id) {
            setCloudProfile(null);
            return;
        }
        let active = true;
        fetchMyProfile(cloudUser.id)
            .then((prof) => { if (active) setCloudProfile(prof); })
            .catch(() => {});
        return () => { active = false; };
    }, [cloudUser?.id]);

    // 2. Hidratación inicial + Suscripción Realtime + Re-sincronización al volver online
    useEffect(() => {
        if (!cloudUser?.id) {
            profileHydratedRef.current = false;
            setProfileSyncState('local');
            return;
        }

        let active = true;
        const userId = cloudUser.id;

        const applyRemoteRow = (row) => {
            if (!row || !active) return;
            // Evitar eco de cambios hechos por este mismo dispositivo
            if (row.ui_prefs?._src && row.ui_prefs._src === clientDeviceIdRef.current) return;

            suppressCloudPushRef.current = true;
            if (typeof row.notes === 'string') setNotes(row.notes);
            if (Array.isArray(row.fav_calculators)) setFavCalculators(row.fav_calculators);
            if (Array.isArray(row.pad_recipes)) setPadRecipes(row.pad_recipes);
            if (row.shortcuts_data) {
                if (Array.isArray(row.shortcuts_data.favoriteLinkIds)) {
                    setFavoriteLinkIds(row.shortcuts_data.favoriteLinkIds);
                } else if (Array.isArray(row.shortcuts_data.sectors)) {
                    // Compatibilidad retroactiva con formato v1
                    const extractedFavs = [];
                    row.shortcuts_data.sectors.forEach((s) =>
                        (s.subsectors || []).forEach((sub) =>
                            (sub.links || []).forEach((l) => { if (l.isFavorite) extractedFavs.push(l.id); })
                        )
                    );
                    if (extractedFavs.length > 0) setFavoriteLinkIds(extractedFavs);
                }
                if (row.shortcuts_data.lastUsedLinks && typeof row.shortcuts_data.lastUsedLinks === 'object') {
                    setLastUsedLinks(row.shortcuts_data.lastUsedLinks);
                }
            }
            setTimeout(() => {
                suppressCloudPushRef.current = false;
            }, 350);
        };

        const bootstrapProfileSync = async () => {
            if (typeof navigator !== 'undefined' && navigator.onLine === false) {
                profileHydratedRef.current = true;
                setProfileSyncState('offline');
                return;
            }
            setProfileSyncState('syncing');
            try {
                const remote = await fetchUserPreferences(userId);
                if (!active) return;

                const previousOwner = getProfileSyncOwner();
                const isDifferentUserOnSharedPc = Boolean(previousOwner && previousOwner !== userId);

                if (remote && (isDifferentUserOnSharedPc || !isProfileSyncDirty(userId))) {
                    // Hidratar siempre el perfil real del usuario desde la nube (sin arrastrar datos de otro usuario en la misma PC)
                    applyRemoteRow(remote);
                    setProfileSyncOwner(userId);
                    setProfileSyncState('synced');
                } else if (!remote && isDifferentUserOnSharedPc) {
                    // Usuario nuevo en PC compartida: iniciar preferencias personales limpias en lugar de subir notas/favoritos del usuario anterior
                    suppressCloudPushRef.current = true;
                    setNotes('');
                    setFavCalculators([]);
                    setPadRecipes([]);
                    setFavoriteLinkIds([]);
                    setLastUsedLinks({});
                    setProfileSyncOwner(userId);
                    const cleanPayload = {
                        notes: '',
                        fav_calculators: [],
                        pad_recipes: [],
                        shortcuts_data: { v: 2, favoriteLinkIds: [], lastUsedLinks: {} },
                        ui_prefs: latestSyncPayloadRef.current?.ui_prefs || {}
                    };
                    const res = await upsertUserPreferences(userId, cleanPayload);
                    setTimeout(() => { suppressCloudPushRef.current = false; }, 350);
                    if (active) setProfileSyncState(res.status === 'SYNCED' ? 'synced' : 'offline');
                } else {
                    // Primera sincronización del mismo usuario o ediciones locales offline del mismo usuario
                    const res = await upsertUserPreferences(userId, latestSyncPayloadRef.current);
                    setProfileSyncOwner(userId);
                    if (active) setProfileSyncState(res.status === 'SYNCED' ? 'synced' : 'offline');
                }
            } catch (e) {
                if (active) setProfileSyncState('offline');
            } finally {
                profileHydratedRef.current = true;
            }
        };

        bootstrapProfileSync();
        const unsubRealtime = subscribeUserPreferences(userId, (remoteRow) => {
            applyRemoteRow(remoteRow);
            if (active) setProfileSyncState('synced');
        });

        const handleOnlineFlush = async () => {
            if (!active) return;
            if (isProfileSyncDirty(userId)) {
                setProfileSyncState('syncing');
                const res = await upsertUserPreferences(userId, latestSyncPayloadRef.current);
                if (active) setProfileSyncState(res.status === 'SYNCED' ? 'synced' : 'offline');
            } else {
                const remote = await fetchUserPreferences(userId).catch(() => null);
                if (remote && active) {
                    applyRemoteRow(remote);
                    setProfileSyncState('synced');
                }
            }
        };
        const handleOfflineFlag = () => {
            if (active) setProfileSyncState('offline');
        };

        window.addEventListener('online', handleOnlineFlush);
        window.addEventListener('offline', handleOfflineFlag);

        return () => {
            active = false;
            unsubRealtime();
            window.removeEventListener('online', handleOnlineFlush);
            window.removeEventListener('offline', handleOfflineFlag);
        };
    }, [cloudUser?.id]);

    // Monitor global de conectividad (visible como píldora discreta solo cuando no hay señal)
    useEffect(() => {
        if (typeof window === 'undefined') return;
        const onUp = () => setIsAppOffline(false);
        const onDown = () => setIsAppOffline(true);
        window.addEventListener('online', onUp);
        window.addEventListener('offline', onDown);
        return () => {
            window.removeEventListener('online', onUp);
            window.removeEventListener('offline', onDown);
        };
    }, []);

    // 3. Guardado automático debounced (900ms) en Supabase cada vez que cambian notas, favoritos, recetas PAD o accesos
    useEffect(() => {
        if (!cloudUser?.id || !profileHydratedRef.current || suppressCloudPushRef.current) return;

        const timer = setTimeout(async () => {
            if (suppressCloudPushRef.current) return;
            if (typeof navigator !== 'undefined' && navigator.onLine === false) {
                setProfileSyncState('offline');
                await upsertUserPreferences(cloudUser.id, latestSyncPayloadRef.current);
                return;
            }
            setProfileSyncState('syncing');
            const res = await upsertUserPreferences(cloudUser.id, latestSyncPayloadRef.current);
            setProfileSyncState(res.status === 'SYNCED' ? 'synced' : res.status === 'QUEUED_OFFLINE' ? 'offline' : 'local');
        }, 900);

        return () => clearTimeout(timer);
    }, [cloudUser?.id, notes, favCalculators, padRecipes, favoriteLinkIds, lastUsedLinks, darkMode, lang, cardSize, sidebarCollapsed]);

    const toggleFavCalculator = (tabId) => {
        if (!tabId) return;
        setFavCalculators((prev) =>
            prev.includes(tabId) ? prev.filter((id) => id !== tabId) : [...prev, tabId]
        );
    };

    // GA4 section_navigated + Radar usage tracking for main tabs
    useEffect(() => {
        let sectionName = activeSector;
        // Map sectors to user-friendly technical names
        if (activeSector === 'home') {
            sectionName = 'home_hub';
        } else if (activeSector === 'favorites') {
            sectionName = 'favorites';
        } else if (activeSector === 'calculator') {
            sectionName = 'fluid_calculators';
            recordUsageHit('module', 'calculator', 'Calculadora de Fluido');
        } else if (activeSector === 'formulation') {
            sectionName = 'fluid_formulation';
            recordUsageHit('module', 'formulation', 'Formulación de Fluido');
        } else if (activeSector === 'inventory') {
            sectionName = 'inventory_reconciliation';
            recordUsageHit('module', 'inventory', 'Conciliación WellSight');
        } else if (activeSector === 'piletas') {
            sectionName = 'mud_pit_system';
            recordUsageHit('module', 'piletas', 'Sistema de Piletas');
        } else if (activeSector === 'warehouse') {
            sectionName = 'warehouse_lots';
            recordUsageHit('module', 'warehouse', 'Almacén y Lotes');
        } else {
            // Map sector IDs to clean names
            switch (activeSector) {
                case 'sec_safety':
                    sectionName = 'hse_risk_management';
                    break;
                case 'sec_lab':
                    sectionName = 'lab_calibrations';
                    break;
                case 'sec_qa':
                    sectionName = 'quality_process_management';
                    break;
                case 'sec_software':
                    sectionName = 'software_standards_download';
                    break;
                case 'sec_hr':
                    sectionName = 'human_resources';
                    break;
                case 'sec_corp':
                    sectionName = 'corporate_links';
                    break;
                default:
                    // Fallback to normalized sector name or ID
                    const foundSec = sectors.find(s => s.id === activeSector);
                    sectionName = foundSec ? foundSec.name.toLowerCase().replace(/[^a-z0-9]+/g, '_') : activeSector;
                    break;
            }
        }

        if (typeof gtag === 'function') {
            gtag('event', 'section_navigated', {
                section_name: sectionName
            });
        }
    }, [activeSector, sectors]);

    // Todos los módulos guardan automáticamente en localStorage / IndexedDB / Supabase sin aviso molesto al cerrar pestaña

    const exportData = () => {
        const backup = {};
        for (let i = 0; i < localStorage.length; i++) {
            const key = localStorage.key(i);
            if (key.startsWith('baroid_') || key.startsWith('lmp_')) {
                try {
                    backup[key] = JSON.parse(localStorage.getItem(key));
                } catch (e) {
                    backup[key] = localStorage.getItem(key);
                }
            }
        }

        backup._meta = {
            date: new Date().toISOString(),
            app: 'BaroidHub',
            version: CURRENT_CODE_VERSION
        };

        const dataStr = JSON.stringify(backup, null, 2);
        const dataUri = 'data:application/json;charset=utf-8,' + encodeURIComponent(dataStr);
        const exportFileDefaultName = `BaroidHub_FullBackup_${new Date().toISOString().split('T')[0]}.json`;

        const linkElement = document.createElement('a');
        linkElement.setAttribute('href', dataUri);
        linkElement.setAttribute('download', exportFileDefaultName);
        document.body.appendChild(linkElement);
        linkElement.click();
        document.body.removeChild(linkElement);
    };

    const importData = (e) => {
        const file = e.target.files[0];
        if (!file) return;

        if (!confirm(translations[lang].importWarning)) {
            e.target.value = '';
            return;
        }

        const reader = new FileReader();
        reader.onload = (event) => {
            try {
                const backup = JSON.parse(event.target.result);

                if (!backup._meta && !confirm(translations[lang].importNoMeta)) {
                    return;
                }

                Object.keys(backup).forEach(key => {
                    if (key !== '_meta') {
                        const val = typeof backup[key] === 'object' ? JSON.stringify(backup[key]) : backup[key];
                        localStorage.setItem(key, val);
                    }
                });

                alert(translations[lang].importSuccess);
                window.location.reload();
            } catch (err) {
                console.error(err);
                alert(translations[lang].importError);
            }
        };
        reader.readAsText(file);
    };

    const toggleFavorite = (lid) => {
        setFavoriteLinkIds((prev) =>
            prev.includes(lid) ? prev.filter((id) => id !== lid) : [...prev, lid]
        );
    };

    const trackLinkClick = (lid) => {
        // Find the link metadata to track via GA4
        let foundLink = null;
        let foundSector = null;
        for (const s of sectors) {
            for (const sub of s.subsectors || []) {
                const l = (sub.links || []).find(x => x.id === lid);
                if (l) {
                    foundLink = l;
                    foundSector = s;
                    break;
                }
            }
            if (foundLink) break;
        }

        if (foundLink) {
            let category = 'external_tools';
            if (foundSector) {
                const secId = foundSector.id;
                if (secId === 'sec_safety') category = 'hse';
                else if (secId === 'sec_lab') category = 'laboratory';
                else if (secId === 'sec_qa') category = 'quality_assurance';
                else if (secId === 'sec_software') category = 'software_downloads';
                else if (secId === 'sec_hr') category = 'human_resources';
                else if (secId === 'sec_corp') category = 'corporate';
            }

            if (typeof gtag === 'function') {
                gtag('event', 'useful_link_clicked', {
                    link_text: foundLink.name,
                    link_url: foundLink.url,
                    link_category: category
                });
            }
            recordUsageHit('link', lid, foundLink.name_es || foundLink.name);
        }

        setLastUsedLinks((prev) => ({ ...prev, [lid]: Date.now() }));
    };

    // Abre un modal colaborativo verificando sesión; si no inició sesión, abre login rápido y luego continúa automático
    const openProtectedModal = useCallback((modalType, data = {}) => {
        if (!cloudUser) {
            pendingAuthActionRef.current = { modalType, data };
            setModalData({});
            setShowModal('quick-auth');
            showHubToast(
                lang === 'en'
                    ? 'Sign in with your ID to add, edit, or report shared links.'
                    : 'Iniciá sesión con tu legajo para aportar, actualizar o reportar links.'
            );
            return;
        }
        setModalData(data);
        setShowModal(modalType);
    }, [cloudUser, lang, showHubToast]);

    const handleQuickAuthSuccess = useCallback(() => {
        const pending = pendingAuthActionRef.current;
        pendingAuthActionRef.current = null;
        if (pending) {
            setTimeout(() => {
                setModalData(pending.data || {});
                setShowModal(pending.modalType);
            }, 150);
        }
    }, []);

    const updateItem = async (target, id, newName, newUrl = null, newIcon = null, extra = {}) => {
        if (target === 'sector') {
            await updateHubSector({ id, nameEs: newName, nameEn: extra.nameEn, icon: newIcon });
        } else if (target === 'subsector') {
            await updateHubSubsector({ id, nameEs: newName, nameEn: extra.nameEn });
        } else if (target === 'link') {
            await updateHubLink({
                id,
                subsectorId: extra.subsectorId,
                nameEs: newName,
                nameEn: extra.nameEn,
                url: newUrl,
                description: extra.description
            });
        }
        await refreshHubCatalog();
        showHubToast(lang === 'en' ? `✓ Updated "${newName}" live for everyone.` : `✓ "${newName}" actualizado en vivo para todos.`);
    };

    const addSector = async (name, icon, nameEn = null) => {
        await createHubSector({ nameEs: name, nameEn, icon });
        await refreshHubCatalog();
        showHubToast(lang === 'en' ? `✓ Sector "${name}" added live.` : `✓ Sector "${name}" creado en vivo.`);
    };

    const addSubsector = async (sid, name, nameEn = null) => {
        await createHubSubsector({ sectorId: sid, nameEs: name, nameEn });
        await refreshHubCatalog();
        showHubToast(lang === 'en' ? `✓ Category "${name}" added live.` : `✓ Categoría "${name}" creada en vivo.`);
    };

    const addLink = async (_sid, subsid, name, url, extra = {}) => {
        const created = await createHubLink({
            subsectorId: subsid,
            nameEs: name,
            nameEn: extra.nameEn,
            url,
            description: extra.description
        });
        if (extra.resolvedGapTerm) {
            updateSearchGapStatus(extra.resolvedGapTerm, 'resolved', {
                resolvedLinkId: created?.id || null,
                resolvedByName: cloudProfile?.full_name || cloudUser?.email || ''
            }).catch(() => {});
        }
        await refreshHubCatalog();
        showHubToast(
            extra.resolvedGapTerm
                ? (lang === 'en' ? `✓ "${name}" published & resolved in Usage Radar.` : `✓ "${name}" publicado y resuelto en el Radar de Uso.`)
                : (lang === 'en' ? `✓ "${name}" published live for everyone.` : `✓ "${name}" publicado en vivo para todos.`)
        );
    };

    const handleCreateLinkFromGap = useCallback((gap) => {
        if (!gap) return;
        setModalData({
            sid: sectors[0]?.id || '',
            subsid: sectors[0]?.subsectors?.[0]?.id || '',
            name: gap.sample_query || gap.term_normalized || '',
            resolvedGapTerm: gap.term_normalized
        });
        setShowModal('add-link');
    }, [sectors]);

    const reportLinkBroken = async (linkId, note = '') => {
        await reportHubLinkBroken(linkId, note);
        await refreshHubCatalog();
        showHubToast(lang === 'en' ? '🚩 Link flagged for review.' : '🚩 Enlace reportado para revisión.');
    };

    const deleteItem = async (type, sid, subsid = null, lid = null) => {
        if (!cloudUser) {
            openProtectedModal('link-activity', {});
            return;
        }
        const archiveConfirmMsg = lang === 'en'
            ? `Archive this ${type}? It will be hidden for all users and can be restored anytime from Trash.`
            : `¿Archivar este ${type === 'link' ? 'enlace' : type === 'subsector' ? 'subsector' : 'sector'}? Se ocultará para todos y se puede restaurar en cualquier momento desde la Papelera.`;
        if (!confirm(archiveConfirmMsg)) return;

        try {
            if (type === 'sector') await archiveHubSector(sid);
            else if (type === 'subsector') await archiveHubSubsector(subsid);
            else if (type === 'link') await archiveHubLink(lid);
            await refreshHubCatalog();
            showHubToast(
                lang === 'en'
                    ? '🗂 Archived (reversible anytime from Activity → Trash).'
                    : '🗂 Archivado (reversible en cualquier momento desde Novedades → Papelera).'
            );
        } catch (err) {
            showHubToast(`❌ ${String(err?.message || err)}`);
        }
    };

    const favoritesList = useMemo(() => {
        const favs = [];
        sectors.forEach(s => {
            (s.subsectors || []).forEach(sub => {
                (sub.links || []).forEach(l => {
                    if (l.isFavorite) {
                        favs.push({ ...l, sid: s.id, subsid: sub.id });
                    }
                });
            });
        });
        return favs;
    }, [sectors]);

    const displaySectors = useMemo(() => {
        let data = [];

        if (activeSector === 'favorites') {
            data = [{
                id: 'fav',
                name: translateText('Mis Favoritos', lang),
                icon: 'heart',
                color: '#CC0000',
                subsectors: [{ id: 'fs1', name: translateText('Documentos Destacados', lang), links: favoritesList }]
            }];
        } else if (activeSector === 'home' || activeSector === 'calculator' || activeSector === 'inventory' || activeSector === 'piletas' || activeSector === 'formulation' || activeSector === 'warehouse') {
            data = [];
        } else {
            data = sectors.filter(s => s.id === activeSector);
        }

        const resolveLabel = (item) => {
            if (!item) return '';
            if (lang === 'en') return item.name_en || translateText(item.name_es || item.name, 'en');
            return item.name_es || item.name;
        };

        if (searchQuery && searchQuery.trim() !== '') {
            data = sectors.map(s => {
                const secTranslated = resolveLabel(s);
                return {
                    ...s,
                    subsectors: (s.subsectors || []).map(sub => {
                        const subTranslated = resolveLabel(sub);
                        return {
                            ...sub,
                            links: (sub.links || []).filter(l => {
                                const linkTranslated = resolveLabel(l);
                                return matchesSmartSearch(
                                    [
                                        l.name_es,
                                        l.name_en,
                                        l.name,
                                        linkTranslated,
                                        l.description,
                                        sub.name_es,
                                        sub.name_en,
                                        subTranslated,
                                        s.name_es,
                                        s.name_en,
                                        secTranslated
                                    ],
                                    searchQuery
                                );
                            })
                        };
                    }).filter(sub => sub.links.length > 0)
                };
            }).filter(s => s.subsectors.length > 0);
        }

        return data.map(s => ({
            ...s,
            name: resolveLabel(s),
            subsectors: (s.subsectors || []).map(sub => ({
                ...sub,
                name: resolveLabel(sub),
                links: [...(sub.links || [])]
                    .map(l => ({ ...l, name: resolveLabel(l) }))
                    .sort((a, b) => (stableLastUsed[b.id] || 0) - (stableLastUsed[a.id] || 0))
            }))
        }));
    }, [sectors, activeSector, searchQuery, stableLastUsed, favoritesList, lang]);

    return (
        <div className="bg-[var(--h-bg)] min-h-screen transition-colors duration-300 flex justify-center">
            {isAppOffline && (
                <div className="fixed top-2 left-1/2 -translate-x-1/2 z-[120] px-3.5 py-1.5 rounded-full bg-amber-500 text-slate-950 text-[11px] font-black uppercase tracking-wider shadow-xl flex items-center gap-2 border border-amber-300">
                    <span className="w-2 h-2 rounded-full bg-slate-950 animate-pulse" />
                    <span>
                        {lang === 'en'
                            ? 'Offline Field Mode — Changes saved locally'
                            : 'Modo Campo Sin Conexión — Cambios guardados localmente'}
                    </span>
                </div>
            )}
            {hubToast && (
                <div className="fixed bottom-20 left-3 lg:bottom-6 lg:left-6 z-[115] flex items-center gap-2.5 px-4 py-3 rounded-2xl bg-zinc-900 text-white shadow-2xl border-l-4 border-halliburton-red animate-modal-in max-w-[90vw]">
                    <Icon name="link" size={15} className="text-halliburton-red shrink-0" />
                    <span className="text-xs font-bold">{hubToast.text}</span>
                </div>
            )}
            <div className="flex flex-col lg:flex-row w-full max-w-[1600px] relative shadow-2xl">
                {isMobileSidebarOpen && (
                    <div
                        className="fixed inset-0 bg-black/50 backdrop-blur-sm z-40 lg:hidden animate-fade-in"
                        onClick={() => setIsMobileSidebarOpen(false)}
                    />
                )}
                <Sidebar
                    sectors={sectors.map(s => ({ ...s, name: lang === 'en' ? (s.name_en || translateText(s.name, 'en')) : s.name }))}
                    setActiveSector={setActiveSector}
                    activeSector={activeSector}
                    searchQuery={searchQuery}
                    setSearchQuery={setSearchQuery}
                    isEditing={isEditing}
                    setIsEditing={setIsEditing}
                    darkMode={darkMode}
                    setDarkMode={setDarkMode}
                    resetToDefaults={resetToDefaults}
                    resetSectorsOnly={resetSectorsOnly}
                    exportData={exportData}
                    importData={importData}
                    fileInputRef={fileInputRef}
                    searchInputRef={searchInputRef}
                    notes={notes}
                    setNotes={setNotes}
                    favorites={favoritesList}
                    favCalculators={favCalculators}
                    sidebarCollapsed={sidebarCollapsed}
                    setSidebarCollapsed={setSidebarCollapsed}
                    deleteItem={deleteItem}
                    setShowModal={setShowModal}
                    setModalData={setModalData}
                    openProtectedModal={openProtectedModal}
                    cloudUser={cloudUser}
                    onOpenGuide={() => setShowModal('quick-guide')}
                    onOpenRadar={() => openProtectedModal('link-activity', { initialTab: 'radar' })}
                    cardSize={cardSize}
                    setCardSize={setCardSize}
                    isMobileSidebarOpen={isMobileSidebarOpen}
                    setIsMobileSidebarOpen={setIsMobileSidebarOpen}
                    lang={lang}
                    setLang={setLang}
                />
                <MainContent
                    displaySectors={displaySectors}
                    activeSector={activeSector}
                    setActiveSector={setActiveSector}
                    searchQuery={searchQuery}
                    setSearchQuery={setSearchQuery}
                    requestedCalcTab={requestedCalcTab}
                    setRequestedCalcTab={setRequestedCalcTab}
                    favoritesList={favoritesList}
                    favCalculators={favCalculators}
                    toggleFavCalculator={toggleFavCalculator}
                    padRecipes={padRecipes}
                    setPadRecipes={setPadRecipes}
                    profileSyncState={profileSyncState}
                    hubSyncSource={hubSyncSource}
                    topUsage={topUsage}
                    cloudUser={cloudUser}
                    openProtectedModal={openProtectedModal}
                    sectors={sectors}
                    isEditing={isEditing}
                    setShowModal={setShowModal}
                    setModalData={setModalData}
                    deleteItem={deleteItem}
                    trackLinkClick={trackLinkClick}
                    toggleFavorite={toggleFavorite}
                    cardSize={cardSize}
                    setCardSize={setCardSize}
                    darkMode={darkMode}
                    setDarkMode={setDarkMode}
                    addLink={addLink}
                    setIsMobileSidebarOpen={setIsMobileSidebarOpen}
                    lang={lang}
                    setLang={setLang}
                    showUpdateBanner={showUpdateBanner}
                    setShowUpdateBanner={setShowUpdateBanner}
                    onUpdateApp={handleUpdateApp}
                />
                <Modal
                    showModal={showModal}
                    setShowModal={setShowModal}
                    modalData={modalData}
                    sectors={sectors}
                    addSector={addSector}
                    addSubsector={addSubsector}
                    addLink={addLink}
                    updateItem={updateItem}
                    reportLinkBroken={reportLinkBroken}
                    onCatalogChanged={refreshHubCatalog}
                    onCreateLinkFromGap={handleCreateLinkFromGap}
                    onNavigate={(target) => {
                        setActiveSector(target);
                        setSearchQuery('');
                    }}
                    onAuthSuccess={handleQuickAuthSuccess}
                    isSuperAdmin={cloudProfile?.global_role === 'super_admin'}
                    lang={lang}
                />
                <FloatingNotes
                    notes={notes}
                    setNotes={setNotes}
                    showNotes={showNotes}
                    setShowNotes={setShowNotes}
                    profileSyncState={profileSyncState}
                    lang={lang}
                />
                <UpdateModal
                    isOpen={showUpdateModal}
                    onClose={handleCloseUpdateModal}
                    onUpdate={handleUpdateApp}
                    updateInfo={updateInfo}
                    lang={lang}
                />
            </div>
        </div>
    );
};

export default App;
