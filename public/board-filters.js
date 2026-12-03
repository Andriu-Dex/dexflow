'use strict';
const boardFilters = new Map();
function matchesBoardFilter(task) {
  const filter = boardFilters.get(state.currentBoardId);
  if (!filter) return true;
  return (!filter.column || String(task.columnId) === filter.column)
    && (!filter.label || task.labels.some(label => String(label.id) === filter.label))
    && (!filter.progress || task.isCompleted === (filter.progress === 'done'));
}
(() => {
  const el = id => document.getElementById(id);
  const dialog = el('board-filters');
  const fields = ['column','label','progress'];
  const read = () => Object.fromEntries(fields.map(f => [f,el('filters-'+f).value]));
  const fill = (values = {}) => fields.forEach(f => { el('filters-'+f).value = values[f] || ''; });
  let views, key;
  function options(name = '') {
    el('filters-saved').replaceChildren(new Option('Personalizada',''), ...views.map(v => new Option(v.name,v.name)));
    el('filters-saved').value = name;
    el('filters-delete').disabled = !name;
  }
  function save(next, name) {
    try {
      localStorage.setItem(key, JSON.stringify(next));
      views = next;
      options(name);
      el('filters-feedback').textContent = name ? 'Vista guardada.' : 'Vista eliminada.';
    } catch { el('filters-feedback').textContent = 'El navegador no pudo guardar el cambio.'; }
  }
  el('open-board-filters').onclick = () => {
    el('more-dropdown').classList.remove('open');
    if (!state.currentBoardId) return;
    const member = state.members.find(m => m.is_current_user);
    key = member && 'dexflow-views-'+member.user_id+'-'+state.currentBoardId;
    views = [];
    try {
      const saved = key && JSON.parse(localStorage.getItem(key));
      if (Array.isArray(saved)) views = saved.filter(v => typeof v?.name === 'string');
    } catch { /* Ignore malformed local preferences. */ }
    el('filters-save').disabled = !key;
    el('filters-column').replaceChildren(new Option('Todas',''), ...state.columns.map(c => new Option(c.label,c.id)));
    el('filters-label').replaceChildren(new Option('Todas',''), ...state.labels.map(l => new Option(l.name,l.id)));
    el('filters-name').value = '';
    el('filters-feedback').textContent = '';
    fill(boardFilters.get(state.currentBoardId));
    options();
    dialog.showModal();
  };
  el('filters-saved').onchange = event => {
    const view = views.find(v => v.name === event.target.value);
    fill(view);
    el('filters-name').value = view?.name || '';
    el('filters-delete').disabled = !view;
  };
  el('filters-save').onclick = () => {
    const name = el('filters-name').value.trim();
    if (!name) { el('filters-feedback').textContent = 'Escribe un nombre para guardar la vista.'; el('filters-name').focus(); return; }
    save([...views.filter(v => v.name !== name), {name,...read()}],name);
  };
  el('filters-delete').onclick = () => save(views.filter(v => v.name !== el('filters-saved').value),'');
  el('filters-apply').onclick = () => {
    const filter = read();
    if (Object.values(filter).some(Boolean)) boardFilters.set(state.currentBoardId,filter);
    else boardFilters.delete(state.currentBoardId);
    dialog.close();
    refreshCurrentView();
  };
  el('clear-board-filters').onclick = () => { boardFilters.delete(state.currentBoardId); refreshCurrentView(); };
})();
