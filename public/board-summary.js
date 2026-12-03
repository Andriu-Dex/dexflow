'use strict';
(() => {
  const element = id => document.getElementById(id);
  const summary = element('board-summary');
  function distribution(id, entries) {
    const list = element(id);
    list.replaceChildren();
    const maximum = Math.max(1, ...entries.map(entry => entry[1]));
    for (const [name, count] of entries) {
      const item = document.createElement('li');
      const label = document.createElement('span');
      label.textContent = name;
      const bar = document.createElement('meter');
      bar.min = 0;
      bar.max = maximum;
      bar.value = count;
      bar.setAttribute('aria-hidden', 'true');
      const amount = document.createElement('strong');
      amount.textContent = String(count);
      item.append(label, bar, amount);
      list.append(item);
    }
    if (!entries.length) {
      const empty = document.createElement('li');
      empty.textContent = 'Sin datos para mostrar.';
      list.append(empty);
    }
  }
  element('open-board-summary').onclick = () => {
    element('more-dropdown').classList.remove('open');
    if (!state.currentBoardId) return;
    const tasks = getFilteredTasks();
    const counts = new Map();
    const workload = new Map();
    const names = new Map();
    for (const task of tasks) {
      counts.set(task.columnId, (counts.get(task.columnId) || 0) + 1);
      if (task.isCompleted) continue;
      const members = task.members.length ? task.members : [{user_id:'legacy-' + task.designado, name:task.designado || 'Sin asignar'}];
      for (const member of members) {
        names.set(member.user_id, member.name);
        workload.set(member.user_id, (workload.get(member.user_id) || 0) + 1);
      }
    }
    element('summary-board').textContent = state.boards.find(board => board.id === state.currentBoardId)?.name || '';
    element('summary-count').textContent = 'Tarjetas incluidas con los filtros actuales: ' + tasks.length;
    const metrics = element('summary-metrics');
    metrics.replaceChildren();
    for (const [status, label, count] of [
      ['pending', 'Pendientes', tasks.filter(task => !task.isCompleted).length],
      ['done', 'Completadas', tasks.filter(task => task.isCompleted).length],
      ['unassigned', 'Sin asignar', tasks.filter(task => !task.designado).length]
    ]) {
      const button = document.createElement('button');
      const value = document.createElement('strong');
      value.textContent = String(count);
      button.append(value, label);
      button.onclick = () => {
        summary.close();
        element('report-period').value = 'all';
        element('report-period').dispatchEvent(new Event('change'));
        element('report-status').value = status;
        element('open-board-report').click();
      };
      metrics.append(button);
    }
    distribution('summary-columns', state.columns.map(column => [column.label, counts.get(column.id) || 0]));
    distribution('summary-members', [...workload].sort((a,b) => b[1]-a[1]).map(([id,count]) => [names.get(id), count]));
    summary.showModal();
  };
})();
