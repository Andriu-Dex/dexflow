'use strict';
(() => {
  const byId = id => document.getElementById(id);
  const dialog = byId('board-report');
  const period = byId('report-period');
  const month = byId('report-month');
  const status = byId('report-status');
  let visible = [];
  function dateKey(value) {
    if (!value) return '';
    if (/^\d{4}-\d{2}-\d{2}$/.test(value)) return value;
    const date = new Date(value);
    if (!Number.isFinite(date.getTime())) return '';
    return [date.getFullYear(), String(date.getMonth()+1).padStart(2,'0'), String(date.getDate()).padStart(2,'0')].join('-');
  }
  function render() {
    const today = dateKey(new Date());
    byId('report-month-label').hidden = period.value !== 'month';
    visible = getFilteredTasks().filter(task => {
      const key = dateKey(task.fecha);
      if (period.value === 'month' && (!month.value || !key.startsWith(month.value))) return false;
      if (period.value === 'none' && key) return false;
      switch (status.value) {
        case 'done': return task.isCompleted;
        case 'pending': return !task.isCompleted;
        case 'late': return !task.isCompleted && key && (String(task.fecha).includes('T') ? new Date(task.fecha).getTime() < Date.now() : key < today);
        case 'unassigned': return !task.designado;
        default: return true;
      }
    }).sort((a,b) => (dateKey(a.fecha) || 'z').localeCompare(dateKey(b.fecha) || 'z') || a.id-b.id);
    const list = byId('report-list');
    list.replaceChildren();
    let previous;
    for (const task of visible) {
      const day = dateKey(task.fecha);
      if (previous !== day) {
        const heading = document.createElement('h3');
        heading.textContent = day ? new Date(day+'T12:00:00').toLocaleDateString('es',{weekday:'long',month:'long',day:'numeric',year:'numeric'}) : 'Sin fecha';
        list.append(heading);
        previous = day;
      }
      const row = document.createElement('button');
      row.className = 'report-row';
      const name = document.createElement('strong');
      name.textContent = task.name;
      const context = document.createElement('small');
      context.textContent = [task.estado, task.designado || 'Sin asignar'].join(' · ');
      row.append(name, context);
      row.onclick = () => { dialog.close(); openTaskDetailModal(task.id); };
      list.append(row);
    }
    byId('report-count').textContent = visible.length ? visible.length + ' tarjetas · ' + visible.filter(task=>task.isCompleted).length + ' completadas' : 'No hay tarjetas con los filtros seleccionados.';
    byId('report-csv').disabled = visible.length === 0;
    byId('report-ics').disabled = !visible.some(task => dateKey(task.fecha));
    list.scrollTop = 0;
  }
  byId('open-board-report').onclick = () => {
    byId('report-board').textContent = state.boards.find(board => board.id === state.currentBoardId)?.name || '';
    month.value ||= dateKey(new Date()).slice(0,7);
    render();
    dialog.showModal();
  };
  [period, month, status].forEach(control => control.addEventListener('change', render));
  byId('report-print').onclick = () => window.print();
  function download(contents, type, filename) {
    const url = URL.createObjectURL(new Blob([contents], { type }));
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  byId('report-ics').onclick = () => {
    const utc = value => new Date(value).toISOString().replace(/[-:]/g,'').replace(/\.\d{3}/,'');
    const escape = value => value.replaceAll('\\','\\\\').replace(/\r\n|\r|\n/g,'\\n').replace(/[,;]/g,match => '\\'+match);
    const lines = ['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//DexFlow//Agenda//ES','CALSCALE:GREGORIAN'];
    const stamp = utc(Date.now());
    for (const task of visible.filter(task => dateKey(task.fecha))) {
      const allDay = /^\d{4}-\d{2}-\d{2}$/.test(task.fecha);
      lines.push('BEGIN:VEVENT', 'UID:board-'+state.currentBoardId+'-card-'+task.id+'@'+location.hostname,
        'DTSTAMP:'+stamp, allDay ? 'DTSTART;VALUE=DATE:'+task.fecha.replaceAll('-','') : 'DTSTART:'+utc(task.fecha),
        'SUMMARY:'+escape(task.name), 'END:VEVENT');
    }
    lines.push('END:VCALENDAR');
    const encoder = new TextEncoder();
    const folded = lines.map(line => {
      let bytes = 0, result = '';
      for (const char of line) {
        const size = encoder.encode(char).length;
        if (bytes + size > 75) { result += '\r\n '; bytes = 1; }
        result += char;
        bytes += size;
      }
      return result;
    });
    download(folded.join('\r\n')+'\r\n','text/calendar;charset=utf-8','vencimientos.ics');
  };
  byId('report-csv').onclick = () => {
    const rows = [['Tarjeta','Estado','Responsable','Vencimiento'], ...visible.map(task => [task.name, task.estado, task.designado, task.fecha])];
    const escape = value => {
      let text = String(value ?? '');
      if (/^\s*[=+@-]|^[\t\r\n]/.test(text)) text = "'" + text;
      return '"' + text.replaceAll('"','""') + '"';
    };
    const data = rows.map(row=>row.map(escape).join(',')).join('\r\n');
    download('\uFEFF'+data,'text/csv;charset=utf-8','agenda-tablero.csv');
  };
})();
