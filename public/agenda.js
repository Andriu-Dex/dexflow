'use strict';
if (!localStorage.getItem('andriu-token')) location.replace('login.html');
else {
  document.body.classList.toggle('light-mode', localStorage.getItem('andriu-theme') === 'light');
  const el = id => document.getElementById(id);
  let offset = 0;
  let filters = { status: 'pending', search: '' };
  let sequence = 0;
  async function render() {
    const request = ++sequence;
    el('agenda-prev').disabled = el('agenda-next').disabled = true;
    el('agenda-message').textContent = 'Cargando tareas…';
    el('agenda-list').replaceChildren();
    el('agenda-page').textContent = '';
    try {
      const result = await window.api.getPersonalTasks({ ...filters, offset });
      if (request !== sequence) return;
      if (offset && !result.items.length) { offset = 0; return render(); }
      for (const task of result.items) {
        const row = document.createElement('li');
        const link = document.createElement('a');
        link.href = 'index.html#' + new URLSearchParams({ board:task.board_id, card:task.id });
        const title = document.createElement('strong');
        title.textContent = task.name;
        const context = document.createElement('small');
        context.textContent = [task.board_name, task.column_name].filter(Boolean).join(' · ');
        const due = document.createElement('time');
        const date = task.due_at || (task.due_date && task.due_date + 'T12:00:00');
        due.textContent = date ? new Date(date).toLocaleDateString('es', { dateStyle:'medium' }) : 'Sin fecha';
        link.append(title, context, due);
        row.append(link);
        el('agenda-list').append(row);
      }
      el('agenda-message').textContent = result.items.length ? '' : 'No hay tareas asignadas que coincidan con estos filtros.';
      el('agenda-page').textContent = 'Página ' + (offset / 30 + 1);
      el('agenda-prev').disabled = offset === 0;
      el('agenda-next').disabled = !result.has_more;
    } catch (error) {
      if (request === sequence) el('agenda-message').textContent = 'No se pudieron cargar tus tareas. Pulsa Aplicar para reintentar.';
    }
  }
  el('agenda-filter').onsubmit = event => {
    event.preventDefault();
    filters = { status:el('agenda-status').value, search:el('agenda-search').value.trim() };
    offset = 0;
    render();
  };
  el('agenda-prev').onclick = () => { offset -= 30; render(); };
  el('agenda-next').onclick = () => { offset += 30; render(); };
  render();
}
