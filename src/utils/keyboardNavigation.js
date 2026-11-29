/**
 * Keyboard navigation helper for Oilfield zero-friction UX.
 * Allows moving to next focusable input on Enter key press.
 */
export const handleKeyDownEnterNext = (e) => {
  if (e.key === 'Enter') {
    // Don't intercept if modifier keys or inside a textarea
    if (e.shiftKey || e.altKey || e.ctrlKey || e.metaKey || e.target.tagName === 'TEXTAREA') {
      return;
    }
    
    const form = e.target.form || e.target.closest('[data-form-container]') || e.target.closest('.space-y-6') || e.target.closest('form');
    if (!form) return;

    e.preventDefault();
    const focusable = Array.from(
      form.querySelectorAll('input:not([disabled]):not([type="hidden"]), select:not([disabled]), button:not([disabled]):not([tabindex="-1"])')
    );
    const index = focusable.indexOf(e.target);
    if (index > -1 && index < focusable.length - 1) {
      focusable[index + 1].focus();
      if (typeof focusable[index + 1].select === 'function') {
        focusable[index + 1].select();
      }
    }
  }
};
