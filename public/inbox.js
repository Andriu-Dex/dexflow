'use strict';
if (!localStorage.getItem('andriu-token')) location.replace('login.html');
else {
  document.body.classList.toggle('light-mode', localStorage.getItem('andriu-theme') === 'light');
  const element = id => document.getElementById(id);
  const message = element('inbox-message');
  const list = element('inbox-list');
  let offset = 0;
  let version = 0;
  const markAll = element('inbox-read-all');
  markAll.onclick = async () => {
    markAll.disabled = true;
    try {
      await window.api.put('/me/inbox/read');
      offset = 0;
      await render();
    } catch {
      message.textContent = 'No se pudieron marcar tus avisos. Vuelve a intentarlo.';
      markAll.disabled = false;
    }
  };
  async function render() {
    const request = ++version;
    const status = element('inbox-status').value;
    markAll.disabled = true;
    element('inbox-prev').disabled = element('inbox-next').disabled = true;
    element('inbox-page').textContent = '';
    list.replaceChildren();
    message.textContent = 'Cargando avisos…';
    try {
      const result = await window.api.get('/me/inbox?' + new URLSearchParams({offset, status}));
      if (request !== version) return;
      if (offset && !result.items.length) { offset -= 30; return render(); }
      for (const notice of result.items) {
        const row = document.createElement('li');
        const link = document.createElement('a');
        link.href = 'index.html#' + new URLSearchParams({board:notice.board_id, card:notice.task_id});
        const title = document.createElement('strong');
        title.textContent = notice.task_name;
        const context = document.createElement('small');
        const action = notice.kind === 'mention' ? 'Te mencionaron' : 'Te asignaron';
        context.textContent = [action, notice.board_name, new Date(notice.created_at).toLocaleDateString('es')].join(' · ');
        link.append(title, context);
        row.append(link);
        if (!notice.read_at) {
          const mark = document.createElement('button');
          mark.className = 'btn btn-ghost';
          mark.textContent = 'Marcar como leído';
          mark.setAttribute('aria-label', 'Marcar como leído: ' + notice.task_name);
          mark.onclick = async () => {
            mark.disabled = true;
            try {
              await window.api.put('/me/inbox/' + notice.kind + '/' + notice.source_id + '/read');
              if (request === version) await render();
            } catch {
              if (request === version) message.textContent = 'No se pudo marcar el aviso. Vuelve a intentarlo.';
              mark.disabled = false;
            }
          };
          row.append(mark);
        }
        list.append(row);
      }
      markAll.disabled = !result.unread;
      message.textContent = result.items.length ? 'Avisos sin leer: ' + result.unread : status === 'unread' ? 'Estás al día. No tienes avisos sin leer.' : 'Todavía no tienes avisos.';
      element('inbox-page').textContent = result.items.length ? 'Página ' + (offset / 30 + 1) : '';
      element('inbox-prev').disabled = offset === 0;
      element('inbox-next').disabled = !result.has_more;
    } catch {
      if (request === version) message.textContent = 'No se pudieron cargar tus avisos. Pulsa Actualizar para reintentar.';
    }
  }
  element('inbox-form').onsubmit = event => { event.preventDefault(); render(); };
  element('inbox-status').onchange = () => { offset = 0; render(); };
  element('inbox-prev').onclick = () => { offset -= 30; render(); };
  element('inbox-next').onclick = () => { offset += 30; render(); };
  render();
}
