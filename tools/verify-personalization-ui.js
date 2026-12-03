// Optional browser verification: set PLAYWRIGHT_MODULE to an installed Playwright package.
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const express = require('express');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');

async function main() {
  const app = express();
  app.use(express.static(path.join(__dirname, '..', 'public')));
  const server = app.listen(0, '127.0.0.1');
  await new Promise((resolve) => server.once('listening', resolve));
  const browser = await chromium.launch({ headless: true });
  const screenshots = await fs.mkdtemp(path.join(os.tmpdir(), 'dexflow-personalization-'));
  try {
    for (const viewport of [{ width: 1440, height: 1000 }, { width: 390, height: 844 }]) {
      const context = await browser.newContext({ viewport });
      const page = await context.newPage();
      const errors = [];
      page.on('pageerror', (error) => errors.push(error.message));
      const board = { id: 1, name: 'Tablero de prueba', workspace_id: 1, workspace_role: 'owner', role: 'owner' };
      let boards = [board];
      let failBoardDelete = false;
      let failArchivedDelete = false;
      let failBoardRestore = false;
      let archivedTasks = Array.from({ length: 26 }, (_, index) => ({ id: 70 + index, name: `Tarjeta archivada ${index + 1}`, column_id: 11, deleted_at: '2026-10-06T12:00:00Z' }));
      let columns = [{ id: 10, name: 'Pendiente', color: '#579bfc', position_order: 0 }, { id: 11, name: 'En progreso', color: '#00c875', position_order: 1 }];
      let subjects = [{ id: 20, name: 'Producto', color: '#579bfc' }, { id: 21, name: 'Soporte', color: '#fdab3d' }];
      let label = 'Materia';
      let labels = [{ id: 40, name: 'Importante', color: '#e2445c', card_count: 1 }];
      let widget = { images: ['https://res.cloudinary.com/demo/image/upload/sample.jpg'], effect: 'spin', duration: 2.3, intensity: 4 };
      let failWidget = false;
      let settings = null;
      let failBackground = false;
      let failCover = false;
      let failTaskReload = false;
      let noticeRead = false;
      let nextTaskId = 31;
      const attachments = [{ id: 50, kind: 'file', status: 'ready', mime_type: 'image/png', display_name: 'Portada existente' }];
      let tasks = [{ id: 30, name: 'Tarjeta de prueba', column_id: 10, column_name: 'Pendiente', subject_id: 20, subject_name: 'Producto', priority_name: '', members: [], labels: [], position_order: 0 }];
      await page.route('**/api/**', async (route) => {
        const request = route.request();
        const endpoint = new URL(request.url()).pathname;
        const method = request.method();
        const body = request.postDataJSON();
        let response;
        if (endpoint === '/api/me/inbox/mention/2/read' && method === 'PUT') {
          noticeRead = true;
          return route.fulfill({status:204});
        } else if (endpoint === '/api/me/inbox') {
          const unread = new URL(request.url()).searchParams.get('status') === 'unread';
          response = { items: unread && noticeRead ? [] : [{kind:'mention', source_id:'2', task_id:30, board_id:1, task_name:'Revisar entrega', board_name:board.name, read_at:noticeRead, created_at:'2026-12-03T12:00:00Z'}], has_more:false };
          response.unread = noticeRead ? 0 : 1;
        } else if (endpoint === '/api/widget') {
          if (method === 'PUT') {
            if (failWidget) return route.fulfill({ status: 500, json: { error: { message: 'Error de prueba al guardar' } } });
            widget = body;
          }
          response = widget;
        } else if (endpoint === '/api/boards') {
          const query = new URL(request.url()).searchParams;
          const filtered = boards.filter((item) => query.get('archived') !== 'archived' || item.is_archived);
          const offset = Number(query.get('offset') || 0);
          const limit = Number(query.get('limit') || 50);
          response = { items: filtered.slice(offset, offset + limit), pagination: { has_more: filtered.length > offset + limit } };
        }
        else if (/^\/api\/boards\/\d+\/restore$/.test(endpoint)) {
          if (failBoardRestore) return route.fulfill({ status: 500, json: { error: { message: 'No se pudo restaurar el tablero de prueba' } } });
          const id = Number(endpoint.split('/')[3]);
          boards = boards.map((item) => item.id === id ? { ...item, is_archived: false } : item);
          response = boards.find((item) => item.id === id);
        }
        else if (endpoint.endsWith('/tasks/archived')) {
          const query = new URL(request.url()).searchParams;
          const offset = Number(query.get('offset') || 0);
          const limit = Number(query.get('limit') || 50);
          response = { items: archivedTasks.slice(offset, offset + limit), pagination: { has_more: archivedTasks.length > offset + limit } };
        }
        else if (/\/tasks\/\d+\/restore$/.test(endpoint)) {
          const id = Number(endpoint.split('/')[5]);
          response = archivedTasks.find((task) => task.id === id);
          tasks.push({ ...response, deleted_at: null, members: [], labels: [], column_name: 'En progreso' });
          archivedTasks = archivedTasks.filter((task) => task.id !== id);
        }
        else if (/\/tasks\/\d+\/permanent$/.test(endpoint)) {
          if (failArchivedDelete) return route.fulfill({ status: 500, json: { error: { message: 'No se pudo eliminar la tarjeta de prueba' } } });
          const id = Number(endpoint.split('/')[5]);
          archivedTasks = archivedTasks.filter((task) => task.id !== id);
          return route.fulfill({ status: 204 });
        }
        else if (/^\/api\/boards\/\d+$/.test(endpoint) && method === 'DELETE') {
          const id = Number(endpoint.split('/').at(-1));
          assert.equal(body.confirmation_name, boards.find((item) => item.id === id).name);
          if (failBoardDelete) return route.fulfill({ status: 500, json: { error: { message: 'No se pudo eliminar el tablero de prueba' } } });
          boards = boards.filter((item) => item.id !== id);
          return route.fulfill({ status: 204 });
        }
        else if (endpoint.endsWith('/subject-settings')) {
          if (method === 'PUT') label = body.label;
          response = { label };
        } else if (endpoint.endsWith('/subjects')) {
          if (method === 'POST') subjects.push({ id: 22, ...body });
          response = method === 'POST' ? subjects.at(-1) : subjects;
        } else if (/\/subjects\/\d+$/.test(endpoint)) {
          const id = Number(endpoint.split('/').at(-1));
          if (method === 'DELETE') {
            subjects = subjects.filter((subject) => subject.id !== id);
            tasks = tasks.map((task) => task.subject_id === id ? { ...task, subject_id: body.replacement_id, subject_name: subjects.find((subject) => subject.id === body.replacement_id)?.name || '' } : task);
            return route.fulfill({ status: 204 });
          }
          subjects = subjects.map((subject) => subject.id === id ? { ...subject, ...body } : subject);
          response = subjects.find((subject) => subject.id === id);
        } else if (endpoint.endsWith('/columns')) response = columns;
        else if (endpoint.endsWith('/labels')) {
          if (method === 'POST') labels.push({ id: 41, ...body, card_count: 0 });
          response = method === 'POST' ? labels.at(-1) : labels;
        } else if (/\/labels\/\d+$/.test(endpoint)) {
          const id = Number(endpoint.split('/').at(-1));
          if (method === 'DELETE') { labels = labels.filter((item) => item.id !== id); return route.fulfill({ status: 204 }); }
          labels = labels.map((item) => item.id === id ? { ...item, ...body } : item);
          response = labels.find((item) => item.id === id);
        }
        else if (/\/columns\/\d+$/.test(endpoint) && method === 'DELETE') {
          const id = Number(endpoint.split('/').at(-1));
          assert.equal(body.target_column_id, 11);
          columns = columns.filter((column) => column.id !== id);
          tasks = tasks.map((task) => task.column_id === id ? { ...task, column_id: 11, column_name: 'En progreso' } : task);
          return route.fulfill({ status: 204 });
        } else if (/\/tasks\/\d+\/attachments\/uploads$/.test(endpoint)) response = { attachment: { id: 51 }, upload: { endpoint: `http://127.0.0.1:${server.address().port}/test-provider-upload`, apiKey: 'test', signature: 'test', token: 'test', params: {} } };
        else if (/\/attachments\/51\/confirm$/.test(endpoint)) { attachments.push({ id: '51', kind: 'file', status: 'ready', mime_type: 'image/png', display_name: 'Nueva portada' }); response = attachments.at(-1); }
        else if (/\/tasks\/\d+\/attachments\/cover$/.test(endpoint)) {
          assert.ok(body.attachment_id === null || typeof body.attachment_id === 'number');
          if (failCover) return route.fulfill({ status: 500, json: { error: { message: 'Error de prueba al guardar la portada' } } });
          const taskId = Number(endpoint.split('/')[5]);
          tasks = tasks.map((task) => task.id === taskId ? { ...task, cover_color: null, cover_attachment_id: body.attachment_id, cover_url: body.attachment_id ? 'https://res.cloudinary.com/demo/image/upload/sample.jpg' : null } : task);
          response = tasks.find((task) => task.id === taskId);
        } else if (/\/tasks\/\d+\/attachments\/\d+\/access$/.test(endpoint)) response = { url: 'https://res.cloudinary.com/demo/image/upload/sample.jpg' };
        else if (/\/tasks\/\d+\/attachments$/.test(endpoint)) response = attachments;
        else if (/\/tasks\/\d+$/.test(endpoint) && method === 'PUT') {
          const id = Number(endpoint.split('/').at(-1));
          tasks = tasks.map((task) => task.id === id ? { ...task, ...body, column_name: columns.find((column) => column.id === body.column_id)?.name, ...(body.cover_color ? { cover_attachment_id: null, cover_url: null } : {}) } : task);
          response = tasks.find((task) => task.id === id);
        } else if (endpoint.endsWith('/tasks')) {
          if (method === 'POST') {
            const task = { id: nextTaskId++, ...body, column_name: columns.find((column) => column.id === body.column_id)?.name, members: [], labels: [] };
            tasks.push(task);
            response = task;
          } else {
            if (failTaskReload) {
              failTaskReload = false;
              return route.fulfill({ status: 500, json: { error: { message: 'Error de prueba al recargar el tablero' } } });
            }
            response = tasks;
          }
        }
        else if (endpoint.endsWith('/settings')) {
          if (method === 'PUT') {
            if (failBackground) return route.fulfill({ status: 500, json: { error: { message: 'Error de prueba al guardar el fondo' } } });
            settings = { ...settings, ...body };
          }
          response = { preferences: settings, color_rules: [] };
        }
        else if (endpoint.includes('signature')) response = { cloudName: 'demo', apiKey: 'test', signature: 'test', timestamp: 1, folder: 'test', allowedFormats: 'jpg,jpeg,png,gif,webp' };
        else if (endpoint.endsWith('/members')) response = { items: [{ user_id: 1, name: 'Ana', is_current_user: true }], pagination: { total: 1, limit: 100, offset: 0 } };
        else response = [];
        return route.fulfill({ json: { data: response } });
      });
      await page.addInitScript(() => localStorage.setItem('andriu-token', 'test-only'));
      await page.route('**/test-provider-upload', (route) => route.fulfill({ json: { asset_id: 'asset', public_id: 'image', resource_type: 'image', format: 'png', bytes: 100, version: 1, signature: 'test' } }));
      await page.route('https://api.cloudinary.com/**', (route) => route.fulfill({ json: { secure_url: 'https://res.cloudinary.com/demo/image/upload/sample.jpg' } }));
      const url = `http://127.0.0.1:${server.address().port}`;
      await page.goto(url);
      await page.route('https://res.cloudinary.com/demo/image/upload/sample.jpg', route => route.fulfill({
        contentType:'image/svg+xml', body:'<svg xmlns="http://www.w3.org/2000/svg" width="2400" height="1200"><rect width="1200" height="1200" fill="teal"/></svg>'
      }));
      await page.waitForFunction(() => state.tasks.some(task => task.id === 30));
      await page.keyboard.press('?');
      await page.waitForSelector('#board-shortcuts[open]');
      await page.keyboard.press('Escape');
      await page.keyboard.press('/');
      assert.equal(await page.evaluate(() => document.activeElement.id), 'search-input');
      await page.keyboard.type('?');
      assert.equal(await page.locator('#board-shortcuts[open]').count(), 0);
      await page.click('#search-close');
      await page.click('#btn-more');
      await page.click('#open-board-filters');
      await page.selectOption('#filters-progress', 'done');
      await page.fill('#filters-name', 'Terminadas');
      await page.click('#filters-save');
      await page.click('#filters-apply');
      assert.equal(await page.evaluate(() => getFilteredTasks().length), 0);
      await page.click('#clear-board-filters');
      await page.click('#btn-more');
      await page.click('#open-board-filters');
      await page.selectOption('#filters-saved', 'Terminadas');
      assert.equal(await page.inputValue('#filters-progress'), 'done');
      await page.click('#filters-delete');
      await page.keyboard.press('Escape');
      await page.click('#btn-more');
      await page.click('#open-board-summary');
      assert.match(await page.textContent('#summary-count'), /1$/);
      assert.match(await page.textContent('#summary-members'), /Sin asignar/);
      await page.getByRole('button', {name:'1 Pendientes'}).click();
      assert.equal(await page.inputValue('#report-status'), 'pending');
      await page.keyboard.press('Escape');
      await page.click('#open-board-report');
      await page.waitForSelector('.report-row');
      await page.selectOption('#report-status', 'done');
      assert.equal(await page.locator('.report-row').count(), 0);
      await page.selectOption('#report-status', 'all');
      const download = page.waitForEvent('download');
      await page.click('#report-csv');
      assert.equal((await download).suggestedFilename(), 'agenda-tablero.csv');
      await page.evaluate(() => { state.tasks.find(task => task.id === 30).fecha = '2028-02-29'; });
      await page.selectOption('#report-period', 'month');
      await page.fill('#report-month', '2028-02');
      await page.click('[data-day="2028-02-29"]');
      assert.equal(await page.locator('.report-row').count(), 1);
      const calendarDownload = page.waitForEvent('download');
      await page.click('#report-ics');
      assert.equal((await calendarDownload).suggestedFilename(), 'vencimientos.ics');
      await page.click('[data-day="2028-02-28"]');
      assert.equal(await page.locator('.report-row').count(), 0);
      await page.click('#calendar-reset');
      assert.equal(await page.locator('.report-row').count(), 1);
      await page.screenshot({ path: path.join(screenshots, `board-agenda-${viewport.width}.png`) });
      await page.keyboard.press('Escape');
      await page.waitForFunction(() => document.getElementById('board-selector').options.length === 1);
      await page.evaluate(() => { window.confirmationResult = null; showConfirmModal('¿Archivar este tablero?').then((result) => { window.confirmationResult = result; }); });
      const confirmationBox = await page.locator('#modal-confirm .modal').boundingBox();
      assert.ok(confirmationBox.height < viewport.height / 2);
      await page.screenshot({ path: path.join(screenshots, `confirmation-${viewport.width}.png`), animations: 'disabled' });
      await page.keyboard.press('Escape');
      await page.waitForFunction(() => window.confirmationResult === false);
      await page.click('#btn-manage-labels');
      await page.waitForSelector('[data-label-edit="40"]');
      await page.click('[data-label-edit="40"]');
      await page.fill('#label-manager-name', 'Urgente');
      await page.locator('#label-manager-form button[type="submit"]').click();
      await page.waitForFunction(() => document.getElementById('label-manager-list').textContent.includes('Urgente'));
      await page.click('[data-label-delete="40"]');
      await page.click('#label-manager-delete');
      await page.waitForFunction(() => !document.querySelector('[data-label-delete="40"]'));
      await page.fill('#label-manager-name', 'Cliente');
      await page.locator('#label-manager-form button[type="submit"]').click();
      await page.waitForSelector('[data-label-edit="41"]');
      await page.screenshot({ path: path.join(screenshots, `labels-${viewport.width}.png`), animations: 'disabled' });
      await page.click('#label-manager-done');
      await page.evaluate(() => openEditTaskModal(30));
      await page.selectOption('#edit-cover-color', 'image');
      await page.waitForFunction(() => document.querySelector('#edit-cover-attachment option[value="50"]'));
      await page.selectOption('#edit-cover-attachment', '50');
      await page.click('#modal-edit-save');
      await page.waitForFunction(() => document.getElementById('modal-edit-task').classList.contains('hidden'));
      assert.equal(tasks[0].cover_attachment_id, 50);
      await page.evaluate(() => openEditTaskModal(30));
      await page.fill('#edit-name', 'Tarjeta con portada');
      await page.click('#modal-edit-save');
      await page.waitForFunction(() => document.getElementById('modal-edit-task').classList.contains('hidden'));
      assert.equal(tasks[0].cover_attachment_id, 50);
      await page.evaluate(() => openEditTaskModal(30));
      await page.setInputFiles('#edit-cover-file', { name: 'cover.png', mimeType: 'image/png', buffer: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+j7a0AAAAASUVORK5CYII=', 'base64') });
      await page.screenshot({ path: path.join(screenshots, `cover-${viewport.width}.png`), animations: 'disabled' });
      await page.click('#modal-edit-save');
      await page.waitForFunction(() => document.getElementById('modal-edit-task').classList.contains('hidden'));
      assert.equal(tasks[0].cover_attachment_id, 51);
      await page.evaluate(() => openEditTaskModal(30));
      await page.selectOption('#edit-cover-color', '');
      await page.click('#modal-edit-save');
      await page.waitForFunction(() => document.getElementById('modal-edit-task').classList.contains('hidden'));
      assert.equal(tasks[0].cover_attachment_id, null);
      assert.equal(attachments.length, 2);
      await page.evaluate(() => openNewTaskModal('Pendiente'));
      await page.fill('#task-name', 'Nueva tarjeta con portada');
      await page.selectOption('#task-cover-color', 'image');
      await page.setInputFiles('#task-cover-file', { name: 'new-cover.png', mimeType: 'image/png', buffer: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+j7a0AAAAASUVORK5CYII=', 'base64') });
      await page.click('#modal-task-save');
      await page.waitForFunction(() => document.getElementById('modal-new-task').classList.contains('hidden'));
      assert.equal(tasks.find((task) => task.id === 31).cover_attachment_id, 51);
      assert.equal(await page.locator('#modal-edit-task').evaluate((element) => element.classList.contains('hidden')), true);
      await page.evaluate(() => openNewTaskModal('Pendiente'));
      await page.fill('#task-name', 'Tarjeta con reintento de portada');
      await page.selectOption('#task-cover-color', 'image');
      await page.setInputFiles('#task-cover-file', { name: 'retry-cover.png', mimeType: 'image/png', buffer: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+j7a0AAAAASUVORK5CYII=', 'base64') });
      failCover = true;
      await page.click('#modal-task-save');
      await page.waitForFunction(() => document.getElementById('edit-cover-status').textContent.includes('Error de prueba al guardar la portada'));
      assert.equal(await page.evaluate(() => coverDrafts.edit.uploadedAttachmentId), '51');
      const uploadsBeforeRetry = attachments.length;
      failCover = false;
      await page.click('#modal-edit-save');
      await page.waitForFunction(() => document.getElementById('modal-edit-task').classList.contains('hidden'));
      assert.equal(tasks.find((task) => task.id === 32).cover_attachment_id, 51);
      assert.equal(attachments.length, uploadsBeforeRetry);
      await page.evaluate(() => openNewTaskModal('Pendiente'));
      await page.fill('#task-name', 'Tarjeta guardada antes de fallo de recarga');
      await page.selectOption('#task-cover-color', 'image');
      await page.setInputFiles('#task-cover-file', { name: 'refresh-cover.png', mimeType: 'image/png', buffer: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+j7a0AAAAASUVORK5CYII=', 'base64') });
      failTaskReload = true;
      await page.click('#modal-task-save');
      await page.waitForFunction(() => document.getElementById('toast-container').textContent.includes('La tarjeta y su portada se guardaron'));
      assert.equal(tasks.find((task) => task.id === 33).cover_attachment_id, 51);
      assert.equal(await page.locator('#modal-edit-task').evaluate((element) => element.classList.contains('hidden')), true);
      await page.click('#btn-bg-settings');
      await page.click('[data-bg-tab="images"]');
      await page.setInputFiles('#bg-file-input', { name: 'background.png', mimeType: 'image/png', buffer: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+j7a0AAAAASUVORK5CYII=', 'base64') });
      await page.waitForFunction(() => document.getElementById('background-status').textContent.includes('Imagen subida'));
      await page.locator('#bg-zoom').fill('200');
      await page.waitForFunction(() => frameImage?.naturalWidth === 2400);
      await page.locator('#background-preview').scrollIntoViewIfNeeded();
      const preview = await page.locator('#background-preview').boundingBox();
      const x = preview.x + preview.width / 2, y = preview.y + preview.height / 2;
      await page.mouse.move(x, y);
      await page.mouse.down();
      await page.mouse.move(x + 20, y - 15);
      await page.mouse.up();
      const framing = await page.evaluate(() => [state.background.x, state.background.y]);
      assert.ok(framing[0] < 50 && framing[1] > 50);
      await page.locator('#bg-opacity').evaluate((input) => { input.value = '75'; input.dispatchEvent(new Event('input')); });
      await page.screenshot({ path: path.join(screenshots, `background-${viewport.width}.png`), animations: 'disabled' });
      failBackground = true;
      await page.click('#modal-bg-apply');
      await page.waitForFunction(() => document.getElementById('background-status').textContent.includes('Error de prueba'));
      assert.equal(await page.locator('#modal-background').evaluate((element) => element.classList.contains('hidden')), false);
      failBackground = false;
      await page.click('#modal-bg-apply');
      await page.waitForFunction(() => document.getElementById('modal-background').classList.contains('hidden'));
      assert.equal(settings.background_opacity, 25);
      assert.equal(settings.background_type, 'image');
      assert.deepEqual([settings.background_x,settings.background_y,settings.background_zoom], [...framing,200]);
      await page.click('#btn-bg-settings');
      await page.click('#btn-bg-reset');
      await page.keyboard.press('Escape');
      assert.equal(await page.evaluate(() => state.background.type), 'image');
      assert.deepEqual(await page.evaluate(() => [state.background.x,state.background.y,state.background.zoom]), [...framing,200]);
      await page.screenshot({ path: path.join(screenshots, `toolbar-${viewport.width}.png`), animations: 'disabled' });
      await page.click('#btn-manage-subjects');
      await page.fill('#subject-field-label', 'Categoría');
      await page.locator('#subject-label-form button').click();
      await page.waitForFunction(() => document.querySelector('th.col-materia').textContent === 'Categoría');
      await page.fill('#subject-option-name', 'Investigación');
      await page.locator('#subject-option-form button[type="submit"], #subject-option-form button:not([type])').click();
      await page.waitForFunction(() => document.getElementById('subject-options-list').textContent.includes('Investigación'));
      await page.screenshot({ path: path.join(screenshots, `categories-${viewport.width}.png`), animations: 'disabled' });
      await page.click('[data-delete-subject="20"]');
      await page.selectOption('#subject-replacement', '21');
      await page.click('#subject-delete-confirm');
      await page.waitForFunction(() => !document.querySelector('[data-delete-subject="20"]'));
      assert.equal(tasks[0].subject_name, 'Soporte');
      await page.click('#subjects-done');
      settings.last_view = 'kanban';
      await page.evaluate(() => switchView('kanban', { persist: false }));
      await page.click('.column-delete[data-id="10"]');
      await page.selectOption('#column-removal-target', '11');
      await page.screenshot({ path: path.join(screenshots, `column-removal-${viewport.width}.png`), animations: 'disabled' });
      await page.click('#column-removal-confirm');
      await page.waitForFunction(() => !document.querySelector('.column-delete[data-id="10"]'));
      assert.equal(tasks[0].column_id, 11);
      await page.click('#btn-more');
      await page.click('#btn-menu-widget');
      await page.locator('#celebration-duration').evaluate((input) => { input.value = '2.8'; input.dispatchEvent(new Event('input')); input.dispatchEvent(new Event('change')); });
      await page.waitForFunction(() => document.getElementById('widget-save-status').textContent === 'Guardado en tu cuenta.');
      assert.equal(widget.duration, 2.8);
      failWidget = true;
      await page.selectOption('#celebration-effect-select', 'slide');
      await page.waitForFunction(() => document.getElementById('widget-save-status').textContent.includes('No se guardaron'));
      failWidget = false;
      await page.click('#widget-save-retry');
      await page.waitForFunction(() => document.getElementById('widget-save-status').textContent === 'Guardado en tu cuenta.');
      await page.reload();
      await page.waitForFunction(() => document.getElementById('celebration-duration').value === '2.8');
      await page.waitForFunction(() => document.getElementById('bg-layer').style.backgroundImage.includes('sample.jpg'));
      assert.equal(await page.locator('#bg-layer').evaluate((element) => element.style.opacity), '0.75');
      assert.equal(await page.inputValue('#celebration-effect-select'), 'slide');
      assert.equal(await page.locator('#anim-img-grid .anim-img-item').count(), 1);
      boards.push({ ...board, id: 60, name: 'Eliminar Exactamente', is_archived: true });
      await page.reload();
      await page.waitForFunction(() => document.getElementById('board-selector').options.length === 2);
      await page.selectOption('#board-selector', '60');
      await page.waitForFunction(() => state.currentBoardId === 60);
      await page.click('#btn-board-menu');
      await page.click('#board-menu-delete');
      await page.fill('#board-delete-confirmation', 'eliminar Exactamente');
      assert.equal(await page.isDisabled('#board-delete-submit'), true);
      await page.fill('#board-delete-confirmation', 'Eliminar Exactamente ');
      assert.equal(await page.isDisabled('#board-delete-submit'), true);
      await page.fill('#board-delete-confirmation', 'Eliminar Exactamente');
      assert.equal(await page.isDisabled('#board-delete-submit'), false);
      await page.screenshot({ path: path.join(screenshots, `board-delete-${viewport.width}.png`), animations: 'disabled' });
      failBoardDelete = true;
      await page.click('#board-delete-submit');
      await page.waitForFunction(() => document.getElementById('board-delete-status').textContent.includes('No se pudo eliminar'));
      failBoardDelete = false;
      await page.click('#board-delete-submit');
      await page.waitForFunction(() => document.getElementById('board-selector').options.length === 1);
      assert.equal(boards.length, 1);
      boards.push({ ...board, id: 61, name: 'Tablero recuperable', is_archived: true }, { ...board, id: 62, name: 'Solo lectura', role: 'viewer', is_archived: true });
      await page.click('#btn-more');
      await page.click('#btn-open-archived-boards');
      const archivedAction = (id, action) => `[data-board-id="${id}"][data-archived-board-action="${action}"]`;
      await page.waitForSelector(archivedAction(61, 'restore'));
      assert.equal(await page.isDisabled(archivedAction(62, 'restore')), true);
      assert.equal(await page.isDisabled(archivedAction(62, 'delete')), true);
      failBoardRestore = true;
      await page.click(archivedAction(61, 'restore'));
      await page.waitForFunction(() => document.getElementById('archived-boards-status').textContent.includes('No se pudo restaurar'));
      assert.equal(await page.isDisabled(archivedAction(61, 'restore')), false);
      failBoardRestore = false;
      await page.click(archivedAction(61, 'restore'));
      await page.waitForFunction(() => !document.querySelector('[data-board-id="61"][data-archived-board-action="restore"]'));
      assert.equal(boards.find((item) => item.id === 61).is_archived, false);
      await page.screenshot({ path: path.join(screenshots, `archived-boards-${viewport.width}.png`), animations: 'disabled' });
      await page.click(archivedAction(62, 'view'));
      await page.waitForFunction(() => document.getElementById('modal-archived-boards').classList.contains('hidden'));
      await page.click('#btn-more');
      await page.click('#btn-open-trash');
      await page.waitForSelector('[data-archived-task-restore="70"]');
      assert.equal(await page.isDisabled('[data-archived-task-restore="70"]'), true);
      assert.equal(await page.isDisabled('[data-archived-task-delete="70"]'), true);
      await page.click('#modal-trash-done');
      await page.selectOption('#board-selector', '1');
      await page.waitForFunction(() => state.currentBoardId === 1);
      await page.click('#btn-more');
      await page.click('#btn-open-trash');
      await page.waitForSelector('[data-archived-task-restore="70"]');
      await page.click('#trash-next');
      await page.waitForSelector('[data-archived-task-restore="95"]');
      assert.equal(await page.locator('[data-archived-task-restore]').count(), 1);
      await page.click('[data-archived-task-restore="95"]');
      await page.waitForSelector('[data-archived-task-restore="70"]');
      assert.equal(archivedTasks.length, 25);
      await page.click('[data-archived-task-delete="70"]');
      await page.keyboard.press('Escape');
      assert.equal(archivedTasks.length, 25);
      assert.equal(await page.locator('#modal-trash').evaluate((element) => element.classList.contains('hidden')), false);
      failArchivedDelete = true;
      await page.click('[data-archived-task-delete="70"]');
      await page.click('#modal-confirm-yes');
      await page.waitForFunction(() => document.getElementById('trash-status').textContent.includes('No se pudo eliminar'));
      failArchivedDelete = false;
      await page.click('[data-archived-task-delete="70"]');
      await page.click('#modal-confirm-yes');
      await page.waitForFunction(() => !document.querySelector('[data-archived-task-delete="70"]'));
      assert.equal(archivedTasks.length, 24);
      const archiveFooter = await page.locator('#modal-trash .modal-footer').boundingBox();
      assert.ok(archiveFooter.y + archiveFooter.height <= viewport.height);
      assert.equal(await page.isVisible('#trash-page'), true);
      await page.screenshot({ path: path.join(screenshots, `archived-tasks-${viewport.width}.png`), animations: 'disabled' });
      await page.keyboard.press('Escape');
      assert.deepEqual(errors, []);
      await page.goto(url + '/inbox.html');
      await page.getByRole('button', { name:'Marcar como leído: Revisar entrega' }).click();
      await page.getByText('Estás al día.', {exact:false}).waitFor();
      await page.selectOption('#inbox-status', 'all');
      assert.equal(await page.locator('#inbox-list a').getAttribute('href'), 'index.html#board=1&card=30');
      assert.equal(await page.locator('#inbox-list button').count(), 0);
      assert.deepEqual(errors, []);
      await context.close();
      console.log(`Personalization UI passed at ${viewport.width}px`);
    }
    console.log(`Screenshots: ${screenshots}`);
  } finally {
    await browser.close();
    await new Promise((resolve) => server.close(resolve));
  }
}

main().catch((error) => { console.error(error); process.exitCode = 1; });
