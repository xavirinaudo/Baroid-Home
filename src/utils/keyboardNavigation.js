import { useEffect } from 'react';

/**
 * Keyboard navigation helpers for Oilfield zero-friction UX.
 * - Enter: advances to next focusable input; submits on last field if onLastFieldSubmit is provided.
 * - Shift+Enter: moves backward to previous focusable input.
 * - Escape stack (LIFO): closes only the topmost active layer (Popover -> Modal -> Selection -> Filter).
 */
export const handleKeyDownEnterNext = (e, options = {}) => {
  if (e.key !== 'Enter') return;
  if (e.altKey || e.ctrlKey || e.metaKey || e.target.tagName === 'TEXTAREA') {
    return;
  }

  const form =
    e.target.form ||
    e.target.closest('[data-form-container]') ||
    e.target.closest('.space-y-6') ||
    e.target.closest('form');
  if (!form) return;

  const focusable = Array.from(
    form.querySelectorAll(
      'input:not([disabled]):not([type="hidden"]):not([tabindex="-1"]), select:not([disabled]):not([tabindex="-1"]), button[type="submit"]:not([disabled])'
    )
  ).filter((el) => el.offsetParent !== null);

  const index = focusable.indexOf(e.target);
  if (index === -1) return;

  e.preventDefault();

  if (e.shiftKey) {
    if (index > 0) {
      const prev = focusable[index - 1];
      prev.focus();
      if (typeof prev.select === 'function') prev.select();
    }
    return;
  }

  const isSubmitTrigger = e.target.getAttribute('data-submit-on-enter') === 'true';
  const next = focusable[index + 1];

  if (isSubmitTrigger || !next || next.tagName === 'BUTTON') {
    if (typeof options.onLastFieldSubmit === 'function') {
      options.onLastFieldSubmit();
      return;
    }
    if (next && next.tagName === 'BUTTON' && next.type === 'submit') {
      next.click();
      return;
    }
  }

  if (next) {
    next.focus();
    if (typeof next.select === 'function') {
      next.select();
    }
  }
};

// LIFO Escape Stack Registry
const escapeStack = [];
let globalEscListenerAttached = false;

const dispatchTopEscape = (e) => {
  if (e.key !== 'Escape' || escapeStack.length === 0) return;
  const sorted = [...escapeStack].sort((a, b) => b.priority - a.priority || b.order - a.order);
  const top = sorted[0];
  if (top && typeof top.onClose === 'function') {
    e.preventDefault();
    e.stopPropagation();
    top.onClose();
  }
};

let stackOrderCounter = 0;

export const useEscapeStack = (isActive, onClose, priority = 10) => {
  useEffect(() => {
    if (!isActive || typeof onClose !== 'function') return undefined;

    if (!globalEscListenerAttached && typeof window !== 'undefined') {
      window.addEventListener('keydown', dispatchTopEscape);
      globalEscListenerAttached = true;
    }

    const entry = { id: Symbol('esc'), priority, order: ++stackOrderCounter, onClose };
    escapeStack.push(entry);

    return () => {
      const idx = escapeStack.indexOf(entry);
      if (idx !== -1) escapeStack.splice(idx, 1);
    };
  }, [isActive, onClose, priority]);
};

export const isTypingTarget = (target) => {
  if (!target) return false;
  const tag = target.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable;
};
