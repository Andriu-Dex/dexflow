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
      let columns = [{ id: 10, name: 'Pendiente', color: '#579bfc', position_order: 0 }, { id: 11, name: 'En progreso', color: '#00c875', position_order: 1 }];
      let subjects = [{ id: 20, name: 'Producto', color: '#579bfc' }, { id: 21, name: 'Soporte', color: '#fdab3d' }];
      let label = 'Materia';
      let widget = { images: ['https://res.cloudinary.com/demo/image/upload/sample.jpg'], effect: 'spin', duration: 2.3, intensity: 4 };
      let failWidget = false;
      let tasks = [{ id: 30, name: 'Tarjeta de prueba', column_id: 10, column_name: 'Pendiente', subject_id: 20, subject_name: 'Producto', priority_name: '', members: [], labels: [], position_order: 0 }];
      await page.route('**/api/**', async (route) => {
        const request = route.request();
        const endpoint = new URL(request.url()).pathname;
        const method = request.method();
        const body = request.postDataJSON();
        let response;
        if (endpoint === '/api/widget') {
          if (method === 'PUT') {
            if (failWidget) return route.fulfill({ status: 500, json: { error: { message: 'Error de prueba al guardar' } } });
            widget = body;
          }
          response = widget;
        } else if (endpoint === '/api/boards') response = { items: [board] };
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
        else if (/\/columns\/\d+$/.test(endpoint) && method === 'DELETE') {
          const id = Number(endpoint.split('/').at(-1));
          assert.equal(body.target_column_id, 11);
          columns = columns.filter((column) => column.id !== id);
          tasks = tasks.map((task) => task.column_id === id ? { ...task, column_id: 11, column_name: 'En progreso' } : task);
          return route.fulfill({ status: 204 });
        } else if (endpoint.endsWith('/tasks')) response = tasks;
        else if (endpoint.endsWith('/settings')) response = { preferences: null, color_rules: [] };
        else if (endpoint.endsWith('/members')) response = { items: [], pagination: { total: 0, limit: 100, offset: 0 } };
        else response = [];
        return route.fulfill({ json: { data: response } });
      });
      await page.addInitScript(() => localStorage.setItem('andriu-token', 'test-only'));
      const url = `http://127.0.0.1:${server.address().port}`;
      await page.goto(url);
      await page.waitForFunction(() => document.getElementById('board-selector').options.length === 1);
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
      assert.equal(await page.inputValue('#celebration-effect-select'), 'slide');
      assert.equal(await page.locator('#anim-img-grid .anim-img-item').count(), 1);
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
