import React from 'react';
import Icon from './Icon';
import { translations } from '../data/translations';

const FloatingNotes = ({ notes, setNotes, showNotes, setShowNotes, profileSyncState = 'local', lang }) => {
  const t = translations[lang || 'es'] || translations.es;

  const syncLabel =
    profileSyncState === 'synced'
      ? (lang === 'en' ? 'Cloud Synced' : 'Sincronizado en nube')
      : profileSyncState === 'syncing'
        ? (lang === 'en' ? 'Syncing...' : 'Sincronizando...')
        : profileSyncState === 'offline'
          ? (lang === 'en' ? 'Saved Offline (Queued)' : 'Guardado Offline (Pendiente)')
          : t.autosaved;

  return (
    <div className="fixed bottom-20 right-3 lg:bottom-8 lg:right-8 z-[60] flex flex-col items-end gap-3">
      <div className={`notes-window glass-morphism w-[calc(100vw-1.5rem)] sm:w-80 h-80 sm:h-96 max-h-[62vh] rounded-3xl p-5 sm:p-6 shadow-2xl flex flex-col ${showNotes ? 'visible' : 'hidden'}`}>
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 bg-halliburton-red rounded-lg flex items-center justify-center shadow-lg">
              <Icon name="sticky-note" size={16} className="text-white" />
            </div>
            <span className="text-xs font-black uppercase tracking-widest text-zinc-800 dark:text-white">{t.quickNotes}</span>
          </div>
          <button onClick={() => setShowNotes(false)} className="p-1 text-zinc-400 hover:text-halliburton-red transition-colors">
            <Icon name="x" size={18} />
          </button>
        </div>
        <textarea
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          placeholder={t.notesPlaceholder}
          className="flex-1 w-full bg-transparent border-none resize-none focus:outline-none text-sm leading-relaxed custom-scrollbar notepad-area dark:text-zinc-200"
        />
        <div className="mt-3 pt-3 border-t border-zinc-200/50 dark:border-zinc-700/50 flex justify-between items-center text-[10px] font-bold uppercase tracking-widest">
          <span className={`flex items-center gap-1.5 ${
            profileSyncState === 'synced'
              ? 'text-emerald-600 dark:text-emerald-400'
              : profileSyncState === 'offline'
                ? 'text-amber-600 dark:text-amber-400'
                : 'text-zinc-400'
          }`}>
            {profileSyncState === 'synced' && <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />}
            {profileSyncState === 'offline' && <span className="w-1.5 h-1.5 rounded-full bg-amber-500 animate-pulse" />}
            <span>{syncLabel}</span>
          </span>
          <Icon name={profileSyncState === 'offline' ? 'wifi-off' : 'save'} size={12} className="text-zinc-400" />
        </div>
      </div>

      <button
        onClick={() => setShowNotes(!showNotes)}
        className="notes-bubble w-12 h-12 sm:w-14 sm:h-14 bg-halliburton-red rounded-full flex items-center justify-center text-white shadow-2xl relative"
        title={t.quickNotes}
      >
        <Icon name={showNotes ? 'chevron-down' : 'pencil'} size={22} />
        {!showNotes && notes.length > 0 && (
          <div className="absolute -top-1 -right-1 w-5 h-5 bg-zinc-800 rounded-full border-2 border-white dark:border-zinc-900 flex items-center justify-center text-[8px] font-black">
            <Icon name="check" size={8} />
          </div>
        )}
      </button>
    </div>
  );
};

export default FloatingNotes;
