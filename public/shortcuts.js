'use strict';
(() => {
  const dialog = document.getElementById('board-shortcuts');
  const toggle = document.getElementById('shortcut-toggle');
  const menu = document.getElementById('open-shortcuts');
  try { toggle.checked = localStorage.getItem('dexflow-keyboard-shortcuts') !== 'off'; } catch { /* Use session defaults. */ }
  toggle.onchange = () => {
    try { localStorage.setItem('dexflow-keyboard-shortcuts', toggle.checked ? 'on' : 'off'); } catch { /* Keep session preference. */ }
  };
  menu.onclick = () => {
    document.getElementById('more-dropdown').classList.remove('open');
    document.getElementById('btn-more').focus();
    dialog.showModal();
  };
  document.addEventListener('keydown', event => {
    if (!toggle.checked || event.defaultPrevented || event.isComposing || event.repeat ||
        event.ctrlKey || event.metaKey || event.altKey || !['/', '?'].includes(event.key)) return;
    if (event.target.isContentEditable || event.target.closest('input,select,textarea,[role="textbox"]') ||
        document.querySelector('dialog[open],.modal-overlay:not(.hidden)')) return;
    event.preventDefault();
    if (event.key === '?') dialog.showModal();
    else if (document.getElementById('search-container').classList.contains('open')) document.getElementById('search-input').focus();
    else document.getElementById('btn-search').click();
  });
})();
