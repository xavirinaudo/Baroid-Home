import React, { useState, useEffect } from 'react';
import Icon from './Icon';
import GreetingDashboard from './GreetingDashboard';
import HomeHub from './HomeHub';
import FluidCalculator from './FluidCalculator';
import InventoryConciliation from './InventoryConciliation';
import PiletasSystem from './PiletasSystem';
import FluidFormulation from './FluidFormulation';
import WarehouseLotsSystem from './WarehouseLotsSystem';
import { translations, translateText } from '../data/translations';
import { matchesSmartSearch, stripAccents } from '../utils/smartSearch';
import { recordSearchGap, recordUsageHit } from '../services/telemetryApi';

const getDisplayUrl = (url) => {
    try {
        if (url.startsWith('http')) {
            return new URL(url).hostname.replace('www.', '');
        }
        return url;
    } catch (e) {
        return url;
    }
};
const resolveUrl = (url) => {
    if (url && (url.startsWith('documents/') || url.startsWith('/documents/'))) {
        const cleanUrl = url.startsWith('/') ? url.slice(1) : url;
        const baseUrl = (typeof window !== 'undefined' && window.__BASE_URL__) || '/';
        return `${baseUrl.endsWith('/') ? baseUrl : baseUrl + '/'}${cleanUrl}`;
    }
    return url;
};

class WarehouseErrorBoundary extends React.Component {
    constructor(props) {
        super(props);
        this.state = { hasError: false, error: null };
    }
    static getDerivedStateFromError(error) {
        return { hasError: true, error };
    }
    componentDidCatch(error, errorInfo) {
        console.error("Warehouse Lots System Error:", error, errorInfo);
    }
    render() {
        const isEn = this.props.lang === 'en';
        if (this.state.hasError) {
            return (
                <div className="p-6 bg-red-50 dark:bg-red-950/30 border-2 border-red-500 rounded-3xl text-center space-y-4 max-w-xl mx-auto my-12 animate-fade-in shadow-xl">
                    <div className="w-12 h-12 bg-red-500 text-white rounded-2xl flex items-center justify-center mx-auto shadow-md">
                        <Icon name="alert-triangle" size={24} />
                    </div>
                    <h3 className="text-base font-black uppercase text-red-600 dark:text-red-400">
                        {isEn ? 'Error Loading Warehouse View' : 'Error al Cargar la Vista de Almacén'}
                    </h3>
                    <p className="text-xs text-zinc-600 dark:text-zinc-300 font-mono bg-white dark:bg-slate-900 p-3 rounded-xl border border-red-200 dark:border-red-800 break-words">
                        {this.state.error?.toString()}
                    </p>
                    <div className="flex flex-wrap justify-center gap-3 pt-2">
                        <button
                            onClick={() => this.setState({ hasError: false, error: null })}
                            className="px-5 py-2.5 bg-halliburton-red hover:bg-red-700 text-white rounded-xl text-xs font-black uppercase tracking-wider transition-all shadow-md active:scale-95 cursor-pointer"
                        >
                            {isEn ? 'Retry Load' : 'Reintentar Carga'}
                        </button>
                        <button
                            onClick={() => {
                                const safeData = localStorage.getItem("lmp_warehouse_last_known_good") || localStorage.getItem("baroid_warehouse_backup_persistent");
                                if (safeData) {
                                    localStorage.setItem("lmp_warehouse_state", safeData);
                                    localStorage.setItem("lmp_warehouse_state_vault", safeData);
                                }
                                window.location.reload();
                            }}
                            className="px-5 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-black uppercase tracking-wider transition-all shadow-md active:scale-95 cursor-pointer"
                        >
                            {isEn ? 'Restore Safe Backup' : 'Restaurar Respaldo Seguro'}
                        </button>
                        <button
                            onClick={() => {
                                const raw = localStorage.getItem("lmp_warehouse_state") || localStorage.getItem("lmp_warehouse_last_known_good") || "{}";
                                const blob = new Blob([raw], { type: "application/json" });
                                const url = URL.createObjectURL(blob);
                                const a = document.createElement("a");
                                a.href = url;
                                a.download = `Emergency_Warehouse_Backup_${Date.now()}.json`;
                                document.body.appendChild(a);
                                a.click();
                                document.body.removeChild(a);
                                URL.revokeObjectURL(url);
                            }}
                            className="px-5 py-2.5 bg-zinc-200 dark:bg-slate-800 hover:bg-zinc-300 dark:hover:bg-slate-700 text-zinc-800 dark:text-zinc-200 rounded-xl text-xs font-black uppercase tracking-wider transition-all cursor-pointer"
                        >
                            {isEn ? 'Download Emergency JSON' : 'Descargar JSON de Emergencia'}
                        </button>
                    </div>
                </div>
            );
        }
        return this.props.children;
    }
}

const MainContent = ({
    displaySectors,
    activeSector,
    setActiveSector,
    searchQuery,
    setSearchQuery,
    requestedCalcTab,
    setRequestedCalcTab,
    favoritesList = [],
    favCalculators = [],
    toggleFavCalculator,
    padRecipes = [],
    setPadRecipes,
    profileSyncState = 'local',
    hubSyncSource = 'cache',
    topUsage = [],
    cloudUser = null,
    openProtectedModal,
    sectors,
    isEditing,
    setShowModal,
    setModalData,
    deleteItem,
    trackLinkClick,
    toggleFavorite,
    cardSize,
    setCardSize,
    darkMode,
    setDarkMode,
    addLink,
    setIsMobileSidebarOpen,
    lang,
    setLang,
    showUpdateBanner,
    setShowUpdateBanner,
    onUpdateApp
}) => {
    const [unitMode, setUnitMode] = useState(() => {
        try {
            return localStorage.getItem('baroid_preferred_unit_mode') || 'metric';
        } catch (e) {
            return 'metric';
        }
    });

    useEffect(() => {
        try {
            localStorage.setItem('baroid_preferred_unit_mode', unitMode);
        } catch (e) {}
    }, [unitMode]);

    const [showMobileSearch, setShowMobileSearch] = useState(false);
    const [activeSubFilter, setActiveSubFilter] = useState('all');

    useEffect(() => {
        setActiveSubFilter('all');
    }, [activeSector]);

    const t = translations[lang] || translations['es'];
    const isSearching = Boolean(searchQuery && searchQuery.trim() !== '');
    const isHome = activeSector === 'home';
    const isTechnicalModule = ['calculator', 'formulation', 'inventory', 'piletas', 'warehouse'].includes(activeSector);

    // Índice de Búsqueda Universal Inteligente (sin tildes + sinónimos técnicos ES/EN)
    const calcDirectory = [
        { id: 'volumetrics', label: t.tabWellVol || 'Volúmenes de Pozo & Bomba', icon: 'cylinder', kw: 'volumen pozo casing anular emboladas bomba strokes fondo arriba superficie trepano wellbore displacement' },
        { id: 'mixing', label: t.tabMixing || 'Mezcla (Balance Masa)', icon: 'blend', kw: 'mezcla balance masa blending volumenes densidades densificar mixing' },
        { id: 'rheology', label: t.tabRheology || 'Perfil Reológico', icon: 'trending-up', kw: 'reologia vp yp tau0 fann lecturas 600 300 6 3 herschel bulkley geles rheology viscometer' },
        { id: 'barite', label: t.tabBarite || 'Ajuste de Densidad', icon: 'arrow-up-circle', kw: 'barita densidad peso lodo fluido subir densificar densificacion bolsones weight up barite mud weight' },
        { id: 'lgs_retort', label: t.tabLgsRetort || 'Cálculo LGS y WPS', icon: 'percent', kw: 'lgs wps retorta solidos baja gravedad salinidad cloruros cacl2 agua aceite retort' },
        { id: 'wps_adjust', label: t.tabWpsAdjust || 'Ajuste de WPS', icon: 'zap', kw: 'wps salinidad cloruro calcio salmuera ajustar ppm salinity brine' },
        { id: 'owr', label: t.tabOwr || 'Relación Aceite/Agua', icon: 'droplets', kw: 'owr relacion aceite agua gasoil diesel oil water ratio' },
        { id: 'lgs', label: t.tabLgs || 'Dilución LGS', icon: 'sliders', kw: 'dilucion lgs solidos diluyente refrescamiento dilution' },
        { id: 'slug', label: t.tabSlug || 'Píldoras (Slugs)', icon: 'flask-conical', kw: 'pildora slug bache seco pesada maniobra sondeo pill' },
        { id: 'trip_sheet', label: t.tabTripSheet || 'Planilla de Llenado', icon: 'clipboard-list', kw: 'trip sheet tank planilla llenado maniobra desplazamiento ganancia perdida' },
        { id: 'solids_audit', label: t.tabSolidsAudit || 'Control de Sólidos', icon: 'filter', kw: 'ecs control solidos zarandas centrifugas eficiencia corte solids shaker centrifuge' },
        { id: 'fit', label: t.tabFit || 'Integridad (FIT)', icon: 'shield-check', kw: 'fit lot integridad zapato emw presion prueba formacion integrity' },
        { id: 'eng', label: t.tabEng || 'Hidrostática & Capacidad', icon: 'droplet', kw: 'hidrostatica presion capacidad gradiente fondo hydrostatic' },
        { id: 'pfmf', label: t.tabPfMf || 'Pf/Mf & Tratamiento', icon: 'beaker', kw: 'pf mf titulacion alcalinidad cal carbonatos bicarbonato soda ash lime' },
        { id: 'conv', label: t.tabConv || 'Conversor de Unidades', icon: 'repeat', kw: 'conversor unidades ppg sg gl bbl m3 psi bar gpm lmin converter' }
    ];
    const moduleDirectory = [
        { id: 'home', label: lang === 'en' ? 'Home Hub' : 'Inicio', icon: 'home', kw: 'inicio home principal resumen menu portada' },
        { id: 'calculator', label: t.fluidCalculator || 'Calculadora de Fluido', icon: 'calculator', kw: 'calculadora fluidos calculos ingenieria calculator' },
        { id: 'formulation', label: t.tabFormulation || 'Formulación de Fluido', icon: 'beaker', kw: 'formulacion receta obm wbm salmuera preparar sistema formulation pad' },
        { id: 'inventory', label: t.inventoryReconciliation || 'Conciliación de Inventario', icon: 'clipboard-check', kw: 'conciliacion inventario wellsight cierre fisico barita silo reconciliation' },
        { id: 'piletas', label: t.mudPitSystem || 'Sistema de Piletas', icon: 'layout', kw: 'piletas tanques volumen activo reserva succion pits' },
        { id: 'warehouse', label: t.warehouseLotsTitle || 'Almacén y Lotes', icon: 'package', kw: 'almacen lotes pallets stock quimicos barita silos mapa warehouse lmp' },
        { id: 'favorites', label: t.favorites || 'Favoritos', icon: 'heart', kw: 'favoritos destacados links favorites' }
    ];
    const matchedCalcs = isSearching
        ? calcDirectory.filter((c) => matchesSmartSearch([c.label, c.kw], searchQuery))
        : [];
    const matchedModules = isSearching
        ? moduleDirectory.filter((m) => matchesSmartSearch([m.label, m.kw], searchQuery))
        : [];
    const totalSearchMatches =
        matchedCalcs.length +
        matchedModules.length +
        displaySectors.reduce((acc, s) => acc + s.subsectors.reduce((a2, sub) => a2 + sub.links.length, 0), 0);

    // Radar Inteligente: registra búsquedas sin resultados con debounce 1200ms (solo >= 3 letras)
    useEffect(() => {
        if (!isSearching || totalSearchMatches > 0) return;
        const clean = stripAccents(searchQuery);
        if (clean.length < 3) return;
        const timer = setTimeout(() => {
            recordSearchGap(searchQuery);
        }, 1200);
        return () => clearTimeout(timer);
    }, [isSearching, totalSearchMatches, searchQuery]);

    const brokenLinksCount = React.useMemo(() => {
        let count = 0;
        (sectors || []).forEach((s) =>
            (s.subsectors || []).forEach((sub) =>
                (sub.links || []).forEach((l) => {
                    if (l.health_status === 'broken_reported') count += 1;
                })
            )
        );
        return count;
    }, [sectors]);

    const openLinkAction = (modalType, data = {}) => {
        if (typeof openProtectedModal === 'function') {
            openProtectedModal(modalType, data);
        } else {
            setModalData(data);
            setShowModal(modalType);
        }
    };

    const getLinkFreshBadge = (l) => {
        if (l.health_status === 'broken_reported') {
            return {
                kind: 'broken',
                label: lang === 'en' ? 'Review' : 'Revisar',
                cls: 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/40',
                title: l.broken_report_note
                    ? `🚩 ${l.broken_reported_by_name || ''}: ${l.broken_report_note}`
                    : (lang === 'en' ? 'Flagged as broken — click edit to update URL' : 'Reportado caído — tocá editar para actualizar URL')
            };
        }
        const now = Date.now();
        if (!l.is_official && l.created_at) {
            const ageDays = (now - new Date(l.created_at).getTime()) / 86400000;
            if (ageDays >= 0 && ageDays <= 7) {
                return {
                    kind: 'new',
                    label: lang === 'en' ? 'New' : 'Nuevo',
                    cls: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30',
                    title: l.created_by_name ? `${lang === 'en' ? 'Added by' : 'Agregado por'} ${l.created_by_name}` : ''
                };
            }
        }
        if (l.updated_at && l.updated_by_name) {
            const updDays = (now - new Date(l.updated_at).getTime()) / 86400000;
            if (updDays >= 0 && updDays <= 3) {
                return {
                    kind: 'updated',
                    label: lang === 'en' ? 'Updated' : 'Actualizado',
                    cls: 'bg-sky-500/15 text-sky-700 dark:text-sky-300 border border-sky-500/30',
                    title: `${lang === 'en' ? 'Updated by' : 'Actualizado por'} ${l.updated_by_name}`
                };
            }
        }
        return null;
    };

    return (
        <main className={`flex-1 min-h-screen overflow-x-hidden relative text-left pb-24 lg:pb-8 ${activeSector === 'warehouse' && !isSearching ? 'p-2 sm:p-3 md:p-4' : 'p-3 md:p-6 lg:p-8'}`}>
            {/* Mobile Header Bar */}
            <div className="flex lg:hidden items-center justify-between gap-3 mb-4 bg-white dark:bg-slate-900 p-3 rounded-2xl border border-zinc-200 dark:border-zinc-800 shadow-sm">
                <div className="flex items-center gap-2.5">
                    <button
                        onClick={() => setIsMobileSidebarOpen(true)}
                        className="p-2.5 bg-zinc-50 dark:bg-slate-800 rounded-xl text-zinc-500 dark:text-zinc-300 hover:text-halliburton-red active:scale-95 transition-transform"
                        title={lang === 'es' ? "Abrir Menú" : "Open Menu"}
                    >
                        <Icon name="menu" size={19} />
                    </button>
                    <div className="flex items-center gap-2">
                        <div className="w-7 h-7 bg-halliburton-red rounded-lg flex items-center justify-center shadow-sm">
                            <Icon name="activity" size={15} className="text-white" />
                        </div>
                        <span className="text-sm font-black uppercase tracking-wider text-zinc-800 dark:text-white italic">Baroid Hub</span>
                    </div>
                </div>
                <div className="flex items-center gap-1.5">
                    <button
                        onClick={() => setLang(lang === 'es' ? 'en' : 'es')}
                        className="p-2 bg-zinc-50 dark:bg-slate-800 rounded-xl text-zinc-600 dark:text-zinc-300 font-black text-[11px] tracking-wider flex items-center gap-1"
                        title={lang === 'es' ? "Switch to English" : "Cambiar a Español"}
                    >
                        <Icon name="globe" size={15} className="text-halliburton-red" />
                        <span>{lang.toUpperCase()}</span>
                    </button>
                    {(!isTechnicalModule && !isHome || isSearching) && (
                        <button
                            onClick={() => setCardSize(cardSize === 'large' ? 'small' : 'large')}
                            className="p-2 bg-zinc-50 dark:bg-slate-800 rounded-xl text-zinc-500 dark:text-zinc-400"
                            title={lang === 'es' ? "Cambiar Vista" : "Change View"}
                        >
                            <Icon name={cardSize === 'large' ? "grid-3x3" : "layout-grid"} size={15} />
                        </button>
                    )}
                    <button
                        onClick={() => setDarkMode(!darkMode)}
                        className="p-2 bg-zinc-50 dark:bg-slate-800 rounded-xl text-zinc-500 dark:text-zinc-400"
                        title={darkMode ? (lang === 'es' ? "Modo Claro" : "Light Mode") : (lang === 'es' ? "Modo Oscuro" : "Dark Mode")}
                    >
                        <Icon name={darkMode ? "sun" : "moon"} size={15} />
                    </button>
                </div>
            </div>

            {/* Buscador Rápido Inline para Celulares */}
            {(showMobileSearch || isSearching) && (
                <div className="lg:hidden mb-4">
                    <div className="relative">
                        <input
                            type="text"
                            autoFocus={showMobileSearch}
                            value={searchQuery}
                            onChange={(e) => setSearchQuery && setSearchQuery(e.target.value)}
                            placeholder={t.searchPlaceholder}
                            className="w-full min-h-[44px] bg-white dark:bg-slate-900 border-2 border-halliburton-red/40 focus:border-halliburton-red rounded-2xl pl-10 pr-10 text-sm font-bold text-zinc-900 dark:text-white shadow-sm outline-none"
                        />
                        <Icon name="search" size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-halliburton-red" />
                        <button
                            type="button"
                            onClick={() => {
                                if (setSearchQuery) setSearchQuery('');
                                setShowMobileSearch(false);
                            }}
                            className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-zinc-400 hover:text-halliburton-red"
                        >
                            <Icon name="x" size={16} />
                        </button>
                    </div>
                </div>
            )}

            {/* Top Controls Overlay (Desktop only - oculto en warehouse; selector de tamaño solo en enlaces/favoritos) */}
            {(activeSector !== 'warehouse' || isSearching) && (
                <div className="hidden lg:flex absolute top-6 right-8 z-40 items-center gap-3">
                    <button
                        onClick={() => setLang(lang === 'es' ? 'en' : 'es')}
                        className="px-3.5 py-2.5 bg-white/85 dark:bg-slate-900/85 backdrop-blur-md rounded-2xl border border-zinc-200 dark:border-zinc-800 shadow-lg text-zinc-600 dark:text-zinc-300 hover:scale-105 transition-all font-black text-xs tracking-wider flex items-center gap-2"
                        title={lang === 'es' ? "Switch to English" : "Cambiar a Español"}
                    >
                        <Icon name="globe" size={18} className="text-halliburton-red" />
                        <span>{lang.toUpperCase()}</span>
                    </button>
                    {(!isTechnicalModule && !isHome || isSearching) && (
                        <div className="flex bg-white/85 dark:bg-slate-900/85 backdrop-blur-md p-1 rounded-2xl border border-zinc-200 dark:border-zinc-800 shadow-lg">
                            <button
                                onClick={() => setCardSize('large')}
                                className={`p-2 rounded-xl transition-all ${cardSize === 'large' ? 'bg-halliburton-red text-white shadow-md' : 'text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-300'}`}
                                title={lang === 'es' ? "Vista Grande" : "Large View"}
                            >
                                <Icon name="layout-grid" size={18} />
                            </button>
                            <button
                                onClick={() => setCardSize('small')}
                                className={`p-2 rounded-xl transition-all ${cardSize === 'small' ? 'bg-halliburton-red text-white shadow-md' : 'text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-300'}`}
                                title={lang === 'es' ? "Vista Compacta" : "Compact View"}
                            >
                                <Icon name="grid-3x3" size={18} />
                            </button>
                        </div>
                    )}
                    <button
                        onClick={() => setDarkMode(!darkMode)}
                        className="p-2.5 bg-white/85 dark:bg-slate-900/85 backdrop-blur-md rounded-2xl border border-zinc-200 dark:border-zinc-800 shadow-lg text-zinc-600 dark:text-zinc-300 hover:scale-105 transition-all"
                        title={darkMode ? (lang === 'es' ? "Modo Claro" : "Light Mode") : (lang === 'es' ? "Modo Oscuro" : "Dark Mode")}
                    >
                        <Icon name={darkMode ? "sun" : "moon"} size={19} />
                    </button>
                </div>
            )}

            <div className={activeSector === 'warehouse' && !isSearching ? "w-full max-w-none mx-auto" : (isTechnicalModule ? "max-w-[1440px] mx-auto" : (cardSize === 'small' ? "max-w-[1400px] mx-auto" : "max-w-6xl mx-auto"))}>
                {showUpdateBanner && (
                    <div className="mb-8 p-6 bg-gradient-to-r from-red-50 to-orange-50 dark:from-red-950/20 dark:to-orange-950/20 border-2 border-red-500/30 rounded-[2rem] shadow-xl shadow-red-950/5 flex flex-col md:flex-row items-center justify-between gap-6 animate-pulse-slow">
                        <div className="flex items-center gap-4 text-center md:text-left">
                            <div className="w-12 h-12 bg-halliburton-red rounded-2xl flex items-center justify-center shrink-0 shadow-lg shadow-red-950/30">
                                <Icon name="bell-ring" size={24} className="text-white" />
                            </div>
                            <div>
                                <h3 className="text-base font-black uppercase italic tracking-tight text-zinc-800 dark:text-white">
                                    {lang === 'es' ? "¡Nueva Actualización Disponible!" : "New Update Available!"}
                                </h3>
                                <p className="text-xs text-zinc-600 dark:text-zinc-400 mt-1">
                                    {lang === 'es'
                                      ? "Hemos actualizado la aplicación con mejoras y nuevos accesos. Haz clic en actualizar para aplicar los cambios sin perder tus favoritos ni notas."
                                      : "We have updated the app with improvements and new links. Click update to apply changes without losing your favorites or notes."}
                                </p>
                            </div>
                        </div>
                        <div className="flex items-center gap-3 shrink-0 w-full md:w-auto justify-end">
                            <button
                                onClick={onUpdateApp}
                                className="flex-1 md:flex-initial flex items-center justify-center gap-2 px-6 py-3.5 bg-halliburton-red hover:bg-red-700 text-white rounded-2xl text-xs font-black uppercase tracking-wider transition-all hover:scale-105 active:scale-95 shadow-md shadow-red-950/20"
                            >
                                <Icon name="rotate-cw" size={14} />
                                {lang === 'es' ? "Actualizar Aplicación" : "Update Application"}
                            </button>
                            <button
                                onClick={() => setShowUpdateBanner(false)}
                                className="p-3.5 bg-zinc-100 hover:bg-zinc-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-zinc-500 dark:text-zinc-300 rounded-2xl text-xs font-bold transition-all"
                                title={lang === 'es' ? "Cerrar" : "Close"}
                            >
                                <Icon name="x" size={16} />
                            </button>
                        </div>
                    </div>
                )}

                {(activeSector !== 'warehouse' || isSearching) && (!isHome || isSearching) && (
                    <header className={isTechnicalModule && !isSearching ? "mb-5 lg:mb-6" : "mb-8 lg:mb-10"}>
                        {(!isSearching && activeSector !== 'favorites' && !isTechnicalModule) && <GreetingDashboard lang={lang} />}
                        {isSearching ? (
                            <div className="flex flex-wrap items-center justify-between gap-3 bg-white dark:bg-[#151c2c] p-4 rounded-3xl border border-zinc-200 dark:border-slate-800 shadow-sm lg:pr-44">
                                <div className="flex items-center gap-3">
                                    <div className="w-1.5 h-6 bg-halliburton-red rounded-full" />
                                    <div>
                                        <span className="text-[11px] font-black text-halliburton-red uppercase tracking-widest block">
                                            {lang === 'es' ? 'Búsqueda Universal en toda la app' : 'Universal App Search'}
                                        </span>
                                        <h2 className="text-xl lg:text-2xl font-black uppercase italic leading-tight tracking-tight text-zinc-900 dark:text-white">
                                            &ldquo;{searchQuery}&rdquo; <span className="text-sm font-mono not-italic text-zinc-400 ml-1">({totalSearchMatches})</span>
                                        </h2>
                                    </div>
                                </div>
                                <button
                                    type="button"
                                    onClick={() => setSearchQuery && setSearchQuery('')}
                                    className="px-4 py-2 rounded-xl bg-zinc-100 hover:bg-zinc-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-xs font-black uppercase tracking-wider text-zinc-700 dark:text-slate-200 flex items-center gap-1.5"
                                >
                                    <Icon name="arrow-left" size={14} />
                                    <span>{lang === 'es' ? 'Volver (Esc)' : 'Back (Esc)'}</span>
                                </button>
                            </div>
                        ) : (
                            <div className="space-y-1.5 lg:space-y-2 lg:pr-44">
                                <div className="flex items-center gap-2.5">
                                    <div className="w-1.5 h-5 bg-halliburton-red rounded-full"></div>
                                    <span className="text-[11px] font-bold text-halliburton-red uppercase tracking-widest">
                                        {activeSector === 'favorites' ? t.favorites : (activeSector === 'calculator' ? t.engineeringFluids : (activeSector === 'formulation' ? t.engineeringFluids : (activeSector === 'inventory' ? t.invReconcTitle : (activeSector === 'piletas' ? t.pitsSystemTitle : (translateText(sectors.find(s => s.id === activeSector)?.name, lang) || (lang === 'es' ? 'Explorar' : 'Explore'))))))}
                                    </span>
                                </div>
                                <h2 className={`${isTechnicalModule ? 'text-2xl lg:text-3xl' : 'text-3xl lg:text-5xl'} font-black uppercase italic leading-none tracking-tighter text-zinc-800 dark:text-white truncate`}>
                                    {activeSector === 'favorites' ? t.favorites : (activeSector === 'calculator' ? t.fluidCalculatorTitle : (activeSector === 'formulation' ? t.tabFormulation : (activeSector === 'inventory' ? t.invReconcSubtitle : (activeSector === 'piletas' ? t.pitsSystemTitle : (translateText(sectors.find(s => s.id === activeSector)?.name, lang) || (lang === 'es' ? 'Directorio' : 'Directory'))))))}
                                </h2>
                                {/* Barra Colaborativa en Tiempo Real (visible en pestañas de enlaces útiles) */}
                                {!isTechnicalModule && activeSector !== 'favorites' && (
                                    <div className="pt-3 flex flex-wrap items-center gap-2">
                                        <span
                                            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-[10px] font-black uppercase tracking-wider border ${
                                                hubSyncSource === 'cloud'
                                                    ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300'
                                                    : 'bg-amber-50 dark:bg-amber-950/40 border-amber-200 dark:border-amber-800 text-amber-700 dark:text-amber-300'
                                            }`}
                                        >
                                            <span className={`w-1.5 h-1.5 rounded-full ${hubSyncSource === 'cloud' ? 'bg-emerald-500 animate-ping' : 'bg-amber-500'}`} />
                                            <span>
                                                {hubSyncSource === 'cloud'
                                                    ? (lang === 'en' ? 'Live Cloud Links' : 'Links en Tiempo Real')
                                                    : (lang === 'en' ? 'Offline Cache' : 'Caché Offline')}
                                            </span>
                                        </span>

                                        <button
                                            type="button"
                                            onClick={() => {
                                                const curSec = sectors.find((s) => s.id === activeSector);
                                                openLinkAction('add-link', {
                                                    sid: curSec?.id || sectors[0]?.id,
                                                    subsid: curSec?.subsectors?.[0]?.id || ''
                                                });
                                            }}
                                            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl btn-primary text-[11px] font-black uppercase tracking-wider shadow-sm active:scale-95 transition-all"
                                        >
                                            <Icon name="plus" size={13} />
                                            <span>{lang === 'en' ? 'Add Shared Link' : 'Aportar Link'}</span>
                                        </button>

                                        <button
                                            type="button"
                                            onClick={() => openLinkAction('link-activity', { initialTab: 'audit' })}
                                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white hover:bg-zinc-100 dark:bg-slate-800/80 dark:hover:bg-slate-700 border border-zinc-200 dark:border-slate-700 text-zinc-700 dark:text-slate-200 text-[11px] font-black uppercase tracking-wider transition-colors"
                                        >
                                            <Icon name="history" size={13} className="text-halliburton-red" />
                                            <span>{lang === 'en' ? 'Activity & Radar' : 'Radar & Novedades'}</span>
                                            {brokenLinksCount > 0 && (
                                                <span className="ml-0.5 px-1.5 py-0.2 rounded-full bg-amber-500 text-slate-950 text-[9px] font-black">
                                                    {brokenLinksCount}
                                                </span>
                                            )}
                                        </button>

                                        {!cloudUser && (
                                            <button
                                                type="button"
                                                onClick={() => openLinkAction('quick-auth', {})}
                                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-[10px] font-bold text-zinc-500 hover:text-halliburton-red transition-colors"
                                            >
                                                <Icon name="user" size={12} />
                                                <span>{lang === 'en' ? 'Sign in to contribute' : 'Iniciá sesión para editar'}</span>
                                            </button>
                                        )}
                                    </div>
                                )}
                            </div>
                        )}
                    </header>
                )}

                {/* Resultados de Búsqueda Universal (Calculadoras + Módulos) accesibles desde cualquier pestaña */}
                {isSearching && (
                    <div className="space-y-8 mb-10 animate-fade-in">
                        {matchedCalcs.length > 0 && (
                            <section className="space-y-3">
                                <div className="flex items-center gap-2 border-b border-zinc-200 dark:border-slate-800 pb-2">
                                    <Icon name="calculator" size={16} className="text-halliburton-red" />
                                    <h3 className="text-sm font-black uppercase tracking-wider text-zinc-800 dark:text-white">
                                        {lang === 'es' ? 'Calculadoras de Fluido' : 'Fluid Calculators'}
                                    </h3>
                                </div>
                                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
                                    {matchedCalcs.map((c) => (
                                        <button
                                            key={c.id}
                                            type="button"
                                            onClick={() => {
                                                recordUsageHit('calculator', c.id, c.label);
                                                if (setActiveSector) setActiveSector('calculator');
                                                if (setRequestedCalcTab) setRequestedCalcTab(c.id);
                                                if (setSearchQuery) setSearchQuery('');
                                            }}
                                            className="p-4 rounded-2xl bg-white dark:bg-[#151c2c] border border-zinc-200 dark:border-slate-800 hover:border-halliburton-red shadow-sm hover:shadow-md text-left flex items-center gap-3 transition-all group"
                                        >
                                            <div className="w-10 h-10 rounded-xl bg-red-50 dark:bg-red-950/40 text-halliburton-red flex items-center justify-center shrink-0 group-hover:bg-halliburton-red group-hover:text-white transition-colors">
                                                <Icon name={c.icon} size={18} />
                                            </div>
                                            <div className="min-w-0 flex-1">
                                                <div className="text-xs font-black uppercase text-zinc-900 dark:text-white truncate">{c.label}</div>
                                                <div className="text-[10px] font-bold text-zinc-400 uppercase">{t.fluidCalculator}</div>
                                            </div>
                                            <Icon name="arrow-right" size={14} className="text-zinc-300 group-hover:text-halliburton-red shrink-0" />
                                        </button>
                                    ))}
                                </div>
                            </section>
                        )}

                        {matchedModules.length > 0 && (
                            <section className="space-y-3">
                                <div className="flex items-center gap-2 border-b border-zinc-200 dark:border-slate-800 pb-2">
                                    <Icon name="layout-grid" size={16} className="text-halliburton-red" />
                                    <h3 className="text-sm font-black uppercase tracking-wider text-zinc-800 dark:text-white">
                                        {lang === 'es' ? 'Módulos Operativos' : 'Operational Modules'}
                                    </h3>
                                </div>
                                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                                    {matchedModules.map((m) => (
                                        <button
                                            key={m.id}
                                            type="button"
                                            onClick={() => {
                                                if (setActiveSector) setActiveSector(m.id);
                                                if (setSearchQuery) setSearchQuery('');
                                            }}
                                            className="p-4 rounded-2xl bg-white dark:bg-[#151c2c] border border-zinc-200 dark:border-slate-800 hover:border-halliburton-red shadow-sm hover:shadow-md text-left flex items-center gap-3 transition-all group"
                                        >
                                            <div className="w-10 h-10 rounded-xl bg-zinc-100 dark:bg-slate-800 text-halliburton-red flex items-center justify-center shrink-0 group-hover:bg-halliburton-red group-hover:text-white transition-colors">
                                                <Icon name={m.icon} size={18} />
                                            </div>
                                            <span className="text-xs font-black uppercase text-zinc-900 dark:text-white flex-1 truncate">{m.label}</span>
                                            <Icon name="arrow-right" size={14} className="text-zinc-300 group-hover:text-halliburton-red shrink-0" />
                                        </button>
                                    ))}
                                </div>
                            </section>
                        )}

                        {totalSearchMatches === 0 && (
                            <div className="p-8 sm:p-10 rounded-3xl bg-white dark:bg-[#151c2c] border border-dashed border-zinc-300 dark:border-slate-700 text-center space-y-4">
                                <div className="space-y-1">
                                    <p className="text-sm font-black text-zinc-700 dark:text-slate-200">
                                        {lang === 'es'
                                            ? `No encontramos resultados para "${searchQuery}".`
                                            : `No results found for "${searchQuery}".`}
                                    </p>
                                    <p className="text-xs font-semibold text-zinc-400">
                                        {lang === 'es'
                                            ? 'Esta búsqueda se registra en el Radar de Uso para que el equipo detecte qué enlaces faltan.'
                                            : 'This query is logged anonymously in the Usage Radar so the team knows what links are missing.'}
                                    </p>
                                </div>
                                <div className="flex flex-wrap items-center justify-center gap-2.5">
                                    <button
                                        type="button"
                                        onClick={() =>
                                            openLinkAction('add-link', {
                                                sid: sectors[0]?.id || '',
                                                subsid: sectors[0]?.subsectors?.[0]?.id || '',
                                                name: searchQuery.trim(),
                                                resolvedGapTerm: stripAccents(searchQuery)
                                            })
                                        }
                                        className="px-4 py-2.5 rounded-xl btn-primary text-xs font-black uppercase tracking-wider flex items-center gap-1.5"
                                    >
                                        <Icon name="plus" size={14} />
                                        <span>
                                            {lang === 'es'
                                                ? '¿Tenés este enlace? Aportarlo al Hub'
                                                : 'Have this link? Add it to the Hub'}
                                        </span>
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => setSearchQuery && setSearchQuery('')}
                                        className="px-4 py-2.5 rounded-xl bg-zinc-100 hover:bg-zinc-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-xs font-black uppercase tracking-wider text-zinc-700 dark:text-slate-200"
                                    >
                                        {lang === 'es' ? 'Limpiar búsqueda' : 'Clear search'}
                                    </button>
                                </div>
                            </div>
                        )}
                    </div>
                )}

                {/* Pantalla de Inicio Inteligente (Bienvenida Operativa + HomeHub) */}
                {isHome && !isSearching && (
                    <div className="space-y-6">
                        <GreetingDashboard lang={lang} className="mb-0" />
                        <HomeHub
                            sectors={sectors}
                            favoritesList={favoritesList}
                            favCalculators={favCalculators}
                            calcDirectory={calcDirectory}
                            topUsage={topUsage}
                            hubSyncSource={hubSyncSource}
                            cloudUser={cloudUser}
                            searchQuery={searchQuery}
                            setSearchQuery={setSearchQuery}
                            setActiveSector={setActiveSector}
                            setRequestedCalcTab={setRequestedCalcTab}
                            trackLinkClick={trackLinkClick}
                            openProtectedModal={openLinkAction}
                            setShowModal={setShowModal}
                            setModalData={setModalData}
                            lang={lang}
                        />
                    </div>
                )}

                {/* Módulos Operativos (ocultos con CSS durante búsqueda para conservar 100% de tus datos cargados al volver) */}
                {isTechnicalModule && (
                    <div className={isSearching ? 'hidden' : 'space-y-8'}>
                        {activeSector === 'calculator' && (
                            <FluidCalculator
                                isEditing={isEditing}
                                lang={lang}
                                unitMode={unitMode}
                                setUnitMode={setUnitMode}
                                requestedSubTab={requestedCalcTab}
                                onConsumeRequestedSubTab={() => setRequestedCalcTab && setRequestedCalcTab(null)}
                                favCalculators={favCalculators}
                                toggleFavCalculator={toggleFavCalculator}
                            />
                        )}
                        {activeSector === 'formulation' && (
                            <FluidFormulation
                                isEditing={isEditing}
                                lang={lang}
                                unitMode={unitMode}
                                setUnitMode={setUnitMode}
                                padRecipes={padRecipes}
                                setPadRecipes={setPadRecipes}
                                profileSyncState={profileSyncState}
                            />
                        )}
                        {activeSector === 'inventory' && (
                            <InventoryConciliation isEditing={isEditing} lang={lang} />
                        )}
                        {activeSector === 'piletas' && (
                            <PiletasSystem isEditing={isEditing} lang={lang} unitMode={unitMode} setUnitMode={setUnitMode} />
                        )}
                        {activeSector === 'warehouse' && (
                            <WarehouseErrorBoundary lang={lang}>
                                <WarehouseLotsSystem isEditing={isEditing} lang={lang} setLang={setLang} darkMode={darkMode} setDarkMode={setDarkMode} />
                            </WarehouseErrorBoundary>
                        )}
                    </div>
                )}

                {/* Calculadoras Favoritas dentro de la pestaña Favoritos */}
                {activeSector === 'favorites' && !isSearching && (
                    <section className="mb-10 animate-fade-in">
                        <div className="flex items-center justify-between mb-5 border-b-2 border-zinc-100 dark:border-zinc-800 pb-3">
                            <h3 className="text-xl lg:text-2xl font-extrabold text-zinc-800 dark:text-zinc-200 uppercase italic flex items-center gap-2.5 tracking-tight">
                                <Icon name="star" size={20} className="text-amber-500 fill-amber-400" />
                                <span>{lang === 'es' ? 'Calculadoras Favoritas' : 'Favorite Calculators'}</span>
                            </h3>
                        </div>
                        {favCalculators.length === 0 ? (
                            <div className="p-5 rounded-2xl bg-white dark:bg-[#151c2c] border border-dashed border-zinc-300 dark:border-slate-700 text-xs font-bold text-zinc-500 dark:text-slate-400 flex flex-wrap items-center justify-between gap-3">
                                <span>
                                    {lang === 'es'
                                        ? 'Marcá tus calculadoras más usadas con ★ dentro de Calculadora de Fluido para tenerlas acá en 1 clic.'
                                        : 'Star ★ your most-used calculators inside Fluid Calculator for 1-click access here.'}
                                </span>
                                <button
                                    type="button"
                                    onClick={() => setActiveSector && setActiveSector('calculator')}
                                    className="px-3.5 py-2 rounded-xl btn-primary text-[11px] font-black uppercase tracking-wider"
                                >
                                    {t.fluidCalculator} &rarr;
                                </button>
                            </div>
                        ) : (
                            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
                                {calcDirectory
                                    .filter((c) => favCalculators.includes(c.id))
                                    .map((c) => (
                                        <div
                                            key={`fav-calc-${c.id}`}
                                            className="p-4 rounded-2xl bg-white dark:bg-[#151c2c] border border-zinc-200 dark:border-slate-800 hover:border-halliburton-red shadow-sm hover:shadow-md flex items-center gap-3 transition-all group"
                                        >
                                            <button
                                                type="button"
                                                onClick={() => {
                                                    if (setActiveSector) setActiveSector('calculator');
                                                    if (setRequestedCalcTab) setRequestedCalcTab(c.id);
                                                }}
                                                className="flex items-center gap-3 flex-1 min-w-0 text-left"
                                            >
                                                <div className="w-10 h-10 rounded-xl bg-red-50 dark:bg-red-950/40 text-halliburton-red flex items-center justify-center shrink-0 group-hover:bg-halliburton-red group-hover:text-white transition-colors">
                                                    <Icon name={c.icon} size={18} />
                                                </div>
                                                <div className="min-w-0 flex-1">
                                                    <div className="text-xs font-black uppercase text-zinc-900 dark:text-white truncate">{c.label}</div>
                                                    <div className="text-[10px] font-bold text-zinc-400 uppercase">{t.fluidCalculator}</div>
                                                </div>
                                            </button>
                                            {toggleFavCalculator && (
                                                <button
                                                    type="button"
                                                    onClick={() => toggleFavCalculator(c.id)}
                                                    className="p-1.5 rounded-lg text-amber-500 hover:bg-amber-50 dark:hover:bg-amber-950/40 shrink-0"
                                                    title={lang === 'es' ? 'Quitar de favoritos' : 'Remove favorite'}
                                                >
                                                    <Icon name="star" size={16} className="fill-amber-400" />
                                                </button>
                                            )}
                                        </div>
                                    ))}
                            </div>
                        )}
                    </section>
                )}

                <div className="space-y-16">
                    {((!isTechnicalModule && !isHome) || isSearching) && displaySectors.map(sec => {
                        const visibleSubsectors =
                            !isSearching && activeSector !== 'favorites' && activeSubFilter !== 'all'
                                ? sec.subsectors.filter((sub) => sub.id === activeSubFilter)
                                : sec.subsectors;
                        const totalSecLinks = sec.subsectors.reduce((acc, sub) => acc + (sub.links || []).length, 0);

                        return (
                        <div key={sec.id} className="space-y-10 animate-fade-in">
                            {/* Chips de Salto / Filtro Rápido por Categoría dentro de pestañas de enlaces */}
                            {!isSearching && activeSector !== 'favorites' && sec.subsectors.length > 1 && (
                                <div className="flex flex-wrap items-center gap-2 -mb-4">
                                    <button
                                        type="button"
                                        onClick={() => setActiveSubFilter('all')}
                                        className={`px-3.5 py-1.5 rounded-full text-[11px] font-black uppercase tracking-wider transition-all border ${
                                            activeSubFilter === 'all'
                                                ? 'bg-halliburton-red text-white border-halliburton-red shadow-sm'
                                                : 'bg-white dark:bg-[#151c2c] text-zinc-600 dark:text-slate-300 border-zinc-200 dark:border-slate-800 hover:border-halliburton-red/60'
                                        }`}
                                    >
                                        {lang === 'en' ? 'All' : 'Todos'} ({totalSecLinks})
                                    </button>
                                    {sec.subsectors.map((sub) => (
                                        <button
                                            key={`chip-${sub.id}`}
                                            type="button"
                                            onClick={() => setActiveSubFilter(sub.id)}
                                            className={`px-3.5 py-1.5 rounded-full text-[11px] font-black uppercase tracking-wider transition-all border ${
                                                activeSubFilter === sub.id
                                                    ? 'bg-halliburton-red text-white border-halliburton-red shadow-sm'
                                                    : 'bg-white dark:bg-[#151c2c] text-zinc-600 dark:text-slate-300 border-zinc-200 dark:border-slate-800 hover:border-halliburton-red/60'
                                            }`}
                                        >
                                            {sub.name} ({(sub.links || []).length})
                                        </button>
                                    ))}
                                </div>
                            )}

                            {visibleSubsectors.map(sub => (
                                <section key={sub.id} className="group/sub">
                                    <div className="flex items-center justify-between gap-2 mb-6 border-b-2 border-zinc-100 dark:border-zinc-800 pb-3 flex-wrap">
                                        <h3 className="text-xl lg:text-2xl font-extrabold text-zinc-800 dark:text-zinc-200 uppercase italic flex items-center gap-3 tracking-tight">
                                            {sub.name}
                                        </h3>
                                        {activeSector !== 'favorites' && !isSearching && (
                                            <div className="flex items-center gap-1.5">
                                                <button
                                                    type="button"
                                                    onClick={() => openLinkAction('add-link', { sid: sec.id, subsid: sub.id })}
                                                    className="px-3 py-1.5 rounded-xl bg-zinc-100 hover:bg-halliburton-red hover:text-white dark:bg-slate-800 dark:hover:bg-halliburton-red text-zinc-700 dark:text-slate-200 text-[10px] font-black uppercase tracking-wider transition-colors flex items-center gap-1"
                                                    title={lang === 'en' ? 'Add link to this category' : 'Agregar enlace en esta categoría'}
                                                >
                                                    <Icon name="plus" size={12} />
                                                    <span>{lang === 'en' ? 'Link' : 'Link'}</span>
                                                </button>
                                                {isEditing && (
                                                    <>
                                                        <button onClick={() => openLinkAction('edit-item', { type: 'subsector', id: sub.id, name: sub.name, name_es: sub.name_es, name_en: sub.name_en })} className="p-2 text-zinc-400 hover:text-halliburton-red transition-colors"><Icon name="edit-2" size={16} /></button>
                                                        <button onClick={() => deleteItem('subsector', sec.id, sub.id)} className="p-2 text-zinc-400 hover:text-halliburton-red transition-colors"><Icon name="trash-2" size={16} /></button>
                                                    </>
                                                )}
                                            </div>
                                        )}
                                    </div>
                                    {sub.layout === 'list' ? (
                                        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                                            {sub.links.map((l, lIdx) => {
                                                const freshBadge = getLinkFreshBadge(l);
                                                return (
                                                <div key={l.id} className="relative group/list-item card-entrance" style={{ animationDelay: `${lIdx * 0.05}s` }}>
                                                    <a
                                                        href={resolveUrl(l.url)}
                                                        target="_blank"
                                                        rel="noopener noreferrer"
                                                        onClick={(e) => {
                                                            trackLinkClick(l.id);
                                                            if (l.id === 'l_soft_accuris') {
                                                                e.preventDefault();
                                                                setShowModal('accuris-guide');
                                                            } else if (l.id === 'l_hr_2') {
                                                                e.preventDefault();
                                                                setModalData({ url: resolveUrl(l.url) });
                                                                setShowModal('payslip-warning');
                                                            }
                                                        }}
                                                        className={`flex items-center gap-4 bg-white dark:bg-slate-800/20 border p-4 rounded-2xl hover:bg-zinc-50 dark:hover:bg-slate-800/40 transition-all group-hover/list-item:border-halliburton-red/30 ${
                                                            l.health_status === 'broken_reported' ? 'border-amber-400/70 dark:border-amber-600/60' : 'border-zinc-100 dark:border-zinc-800'
                                                        }`}
                                                    >
                                                        <div className="bg-zinc-50 dark:bg-slate-900 p-2.5 rounded-xl group-hover/list-item:bg-red-50 dark:group-hover/list-item:bg-red-900/20 transition-colors">
                                                            <Icon name="video" size={16} className="text-halliburton-red" />
                                                        </div>
                                                        <div className="flex-1 min-w-0">
                                                            <div className="flex items-center gap-1.5">
                                                                <h4 className="text-[14px] font-bold text-zinc-700 dark:text-zinc-300 truncate tracking-tight">{l.name}</h4>
                                                                {freshBadge && (
                                                                    <span title={freshBadge.title} className={`px-1.5 py-0.2 rounded text-[8.5px] font-black uppercase shrink-0 ${freshBadge.cls}`}>
                                                                        {freshBadge.label}
                                                                    </span>
                                                                )}
                                                            </div>
                                                            <p className="text-[9px] text-zinc-400 font-black uppercase tracking-widest truncate">{getDisplayUrl(l.url)}</p>
                                                        </div>
                                                        <Icon name="external-link" size={14} className="text-zinc-300 dark:text-zinc-700 group-hover/list-item:text-halliburton-red transition-all transform translate-x-2 opacity-0 group-hover/list-item:translate-x-0 group-hover/list-item:opacity-100" />
                                                    </a>
                                                    {!isSearching && (
                                                        <div className={`absolute -top-2 -right-2 flex gap-1 z-10 transition-opacity ${isEditing ? 'opacity-100' : 'opacity-0 group-hover/list-item:opacity-100'}`}>
                                                            <button
                                                                type="button"
                                                                onClick={() => openLinkAction('edit-item', { type: 'link', id: l.id, sid: sec.id, subsid: l.subsector_id || sub.id, name: l.name, name_es: l.name_es, name_en: l.name_en, url: l.url, description: l.description })}
                                                                className="bg-white dark:bg-slate-800 p-1.5 rounded-full text-zinc-500 hover:text-halliburton-red shadow-md border border-zinc-200 dark:border-zinc-700"
                                                                title={lang === 'en' ? 'Update URL / Edit' : 'Actualizar URL / Editar'}
                                                            >
                                                                <Icon name="edit-3" size={11} />
                                                            </button>
                                                            {l.health_status !== 'broken_reported' && (
                                                                <button
                                                                    type="button"
                                                                    onClick={() => openLinkAction('report-broken', { id: l.id, name: l.name })}
                                                                    className="bg-white dark:bg-slate-800 p-1.5 rounded-full text-amber-500 hover:bg-amber-500 hover:text-white shadow-md border border-zinc-200 dark:border-zinc-700"
                                                                    title={lang === 'en' ? 'Flag as broken link' : 'Reportar link roto'}
                                                                >
                                                                    <Icon name="flag" size={11} />
                                                                </button>
                                                            )}
                                                            <button
                                                                type="button"
                                                                onClick={() => deleteItem('link', sec.id, sub.id, l.id)}
                                                                className="bg-halliburton-red p-1.5 rounded-full text-white shadow-md hover:bg-red-700"
                                                                title={lang === 'en' ? 'Archive link (reversible)' : 'Archivar link (reversible)'}
                                                            >
                                                                <Icon name="x" size={11} />
                                                            </button>
                                                        </div>
                                                    )}
                                                </div>
                                                );
                                            })}
                                        </div>
                                    ) : (
                                        <div className={cardSize === 'small'
                                            ? "grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-5"
                                            : "grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8"
                                        }>
                                            {sub.links.map((l, lIdx) => {
                                                const freshBadge = getLinkFreshBadge(l);
                                                return (
                                                <div key={l.id} className="relative group/card card-entrance" style={{ animationDelay: `${lIdx * 0.1}s` }}>
                                                    <a href={resolveUrl(l.url)} target="_blank" rel="noopener noreferrer" onClick={(e) => {
                                                        trackLinkClick(l.id);
                                                        if (l.id === 'l_soft_accuris') {
                                                            e.preventDefault();
                                                            setShowModal('accuris-guide');
                                                        } else if (l.id === 'l_hr_2') {
                                                            e.preventDefault();
                                                            setModalData({ url: resolveUrl(l.url) });
                                                            setShowModal('payslip-warning');
                                                        }
                                                    }} className={`block bg-white dark:bg-slate-800/40 border card-shadow hover-glow h-full overflow-hidden relative ${
                                                        l.health_status === 'broken_reported'
                                                            ? 'border-amber-400/80 dark:border-amber-600/70'
                                                            : 'border-zinc-100 dark:border-zinc-800'
                                                    } ${cardSize === 'small' ? 'p-5 rounded-3xl' : 'p-7 rounded-3xl'}`}>
                                                        <div className={`flex items-center justify-between ${cardSize === 'small' ? 'mb-4' : 'mb-5'}`}>
                                                            <div className={`bg-zinc-50 dark:bg-slate-900 group-hover/card:bg-red-50 dark:group-hover/card:bg-red-900/20 transition-all duration-500 group-hover/card:rotate-[5deg] ${cardSize === 'small' ? 'p-3 rounded-xl' : 'p-3.5 rounded-2xl'}`}>
                                                                <Icon name="file-text" size={22} className="text-halliburton-red" />
                                                            </div>
                                                            <div className="flex gap-1.5 items-center flex-wrap justify-end">
                                                                {freshBadge && (
                                                                    <span title={freshBadge.title} className={`text-[9px] font-black px-2 py-0.5 rounded-md uppercase tracking-wider ${freshBadge.cls}`}>
                                                                        {freshBadge.kind === 'broken' ? '⚠ ' : ''}{freshBadge.label}
                                                                    </span>
                                                                )}
                                                                {l.lastUsed > 0 && !freshBadge && <span className="text-[9px] font-extrabold text-halliburton-red bg-red-50 dark:bg-red-900/30 px-2 py-1 rounded-md uppercase italic animate-pulse">{t.recent}</span>}
                                                                <button
                                                                    onClick={(e) => {
                                                                        e.preventDefault();
                                                                        e.stopPropagation();
                                                                        toggleFavorite(l.id);
                                                                        const btn = e.currentTarget;
                                                                        btn.classList.add('animate-heart-pop');
                                                                        setTimeout(() => btn.classList.remove('animate-heart-pop'), 500);
                                                                    }}
                                                                    className="p-2 text-zinc-300 dark:text-zinc-700 hover:scale-125 transition-all duration-300 active:scale-95"
                                                                >
                                                                    <Icon name="heart" size={22} className={l.isFavorite ? "favorite-active fill-current text-red-500" : "group-hover/card:text-zinc-400"} />
                                                                </button>
                                                            </div>
                                                        </div>
                                                        <h4 className="text-[16px] font-extrabold text-zinc-800 dark:text-zinc-200 uppercase leading-tight line-clamp-2 title-font tracking-tight group-hover/card:text-halliburton-red transition-colors duration-300" style={{ marginBottom: l.description ? '0.4rem' : (cardSize === 'small' ? '1rem' : '1.25rem') }}>{l.name}</h4>
                                                        {l.description && (
                                                            <p className="text-[11px] font-semibold text-zinc-500 dark:text-slate-400 line-clamp-1 mb-3">
                                                                {l.description}
                                                            </p>
                                                        )}
                                                        <div className="flex items-center justify-between mt-auto pt-4 border-t border-zinc-50 dark:border-zinc-800/50">
                                                            <span className="text-[9px] text-zinc-400 dark:text-zinc-500 font-black uppercase tracking-[0.1em] truncate mr-2" title={getDisplayUrl(l.url)}>{getDisplayUrl(l.url)}</span>
                                                            <div className="flex items-center gap-1 text-halliburton-red opacity-0 group-hover/card:opacity-100 transform translate-x-4 group-hover/card:translate-x-0 transition-all duration-500 shrink-0">
                                                                <span className="text-[9px] font-black uppercase">{t.open}</span>
                                                                <Icon name="arrow-right" size={14} />
                                                            </div>
                                                        </div>
                                                    </a>
                                                    {!isSearching && (
                                                        <div className={`absolute -top-2.5 -right-2.5 flex gap-1.5 z-10 transition-opacity ${isEditing ? 'opacity-100' : 'opacity-0 group-hover/card:opacity-100 focus-within:opacity-100'}`}>
                                                            <button
                                                                type="button"
                                                                onClick={() => openLinkAction('edit-item', { type: 'link', id: l.id, sid: sec.id, subsid: l.subsector_id || sub.id, name: l.name, name_es: l.name_es, name_en: l.name_en, url: l.url, description: l.description })}
                                                                className="bg-white dark:bg-slate-800 p-2 rounded-full text-zinc-500 hover:text-halliburton-red shadow-lg border border-zinc-200 dark:border-zinc-700 transition-colors"
                                                                title={lang === 'en' ? 'Update URL / Edit' : 'Actualizar URL / Editar'}
                                                            >
                                                                <Icon name="edit-3" size={13} />
                                                            </button>
                                                            {l.health_status !== 'broken_reported' && (
                                                                <button
                                                                    type="button"
                                                                    onClick={() => openLinkAction('report-broken', { id: l.id, name: l.name })}
                                                                    className="bg-white dark:bg-slate-800 p-2 rounded-full text-amber-500 hover:bg-amber-500 hover:text-white shadow-lg border border-zinc-200 dark:border-zinc-700 transition-colors"
                                                                    title={lang === 'en' ? 'Flag as broken link' : 'Reportar link roto'}
                                                                >
                                                                    <Icon name="flag" size={13} />
                                                                </button>
                                                            )}
                                                            <button
                                                                type="button"
                                                                onClick={() => deleteItem('link', sec.id, sub.id, l.id)}
                                                                className="bg-halliburton-red p-2 rounded-full text-white shadow-lg hover:bg-red-700 transition-colors"
                                                                title={lang === 'en' ? 'Archive link (reversible)' : 'Archivar link (reversible)'}
                                                            >
                                                                <Icon name="x" size={13} />
                                                            </button>
                                                        </div>
                                                    )}
                                                </div>
                                                );
                                            })}
                                        </div>
                                    )}
                                </section>
                            ))}
                        </div>
                        );
                    })}
                </div>
            </div>
            <div className="mt-16 pb-8 flex justify-center items-center gap-2 opacity-30 hover:opacity-100 transition-opacity">
                <div className="w-8 h-[1px] bg-zinc-400"></div>
                <span className="text-[10px] font-black uppercase tracking-[0.3em] text-zinc-500">{t.brandingHeader}</span>
                <div className="w-8 h-[1px] bg-zinc-400"></div>
            </div>

            {/* Barra de Navegación Inferior Fija para Celulares (alcance del pulgar) */}
            <nav className="lg:hidden fixed bottom-0 inset-x-0 z-40 bg-white/95 dark:bg-[#0f172a]/95 backdrop-blur-md border-t border-zinc-200 dark:border-slate-800 px-2 py-1.5 shadow-[0_-4px_20px_rgba(0,0,0,0.08)]">
                <div className="grid grid-cols-4 gap-1 max-w-md mx-auto">
                    <button
                        type="button"
                        onClick={() => { if (setActiveSector) setActiveSector('warehouse'); if (setSearchQuery) setSearchQuery(''); setShowMobileSearch(false); }}
                        className={`flex flex-col items-center justify-center py-1.5 rounded-xl text-[10px] font-black uppercase tracking-tight transition-colors ${
                            activeSector === 'warehouse' && !isSearching && !showMobileSearch ? 'text-halliburton-red bg-red-50 dark:bg-red-950/40' : 'text-zinc-500 dark:text-slate-400'
                        }`}
                    >
                        <Icon name="package" size={18} />
                        <span className="mt-0.5 truncate">{lang === 'es' ? 'Almacén' : 'Warehouse'}</span>
                    </button>
                    <button
                        type="button"
                        onClick={() => { if (setActiveSector) setActiveSector('calculator'); if (setSearchQuery) setSearchQuery(''); setShowMobileSearch(false); }}
                        className={`flex flex-col items-center justify-center py-1.5 rounded-xl text-[10px] font-black uppercase tracking-tight transition-colors ${
                            activeSector === 'calculator' && !isSearching && !showMobileSearch ? 'text-halliburton-red bg-red-50 dark:bg-red-950/40' : 'text-zinc-500 dark:text-slate-400'
                        }`}
                    >
                        <Icon name="calculator" size={18} />
                        <span className="mt-0.5 truncate">{lang === 'es' ? 'Calc.' : 'Calc.'}</span>
                    </button>
                    <button
                        type="button"
                        onClick={() => { if (setActiveSector) setActiveSector('inventory'); if (setSearchQuery) setSearchQuery(''); setShowMobileSearch(false); }}
                        className={`flex flex-col items-center justify-center py-1.5 rounded-xl text-[10px] font-black uppercase tracking-tight transition-colors ${
                            activeSector === 'inventory' && !isSearching && !showMobileSearch ? 'text-halliburton-red bg-red-50 dark:bg-red-950/40' : 'text-zinc-500 dark:text-slate-400'
                        }`}
                    >
                        <Icon name="clipboard-check" size={18} />
                        <span className="mt-0.5 truncate">{lang === 'es' ? 'Concil.' : 'Reconc.'}</span>
                    </button>
                    <button
                        type="button"
                        onClick={() => {
                            setShowMobileSearch((v) => !v);
                            window.scrollTo({ top: 0, behavior: 'smooth' });
                        }}
                        className={`flex flex-col items-center justify-center py-1.5 rounded-xl text-[10px] font-black uppercase tracking-tight transition-colors ${
                            showMobileSearch || isSearching ? 'text-halliburton-red bg-red-50 dark:bg-red-950/40' : 'text-zinc-500 dark:text-slate-400'
                        }`}
                    >
                        <Icon name="search" size={18} />
                        <span className="mt-0.5 truncate">{lang === 'es' ? 'Buscar' : 'Search'}</span>
                    </button>
                </div>
            </nav>
        </main>
    );
};

export default MainContent;
