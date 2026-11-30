import assert from 'node:assert/strict';
import test from 'node:test';
import { chromium } from 'playwright';
import { CATEGORIES, changeGridFilter, clickCategoryTab } from '../src/bitrix-partner-requests.mjs';

test('Bitrix notification overlay permits verified scans of both category tabs', async () => {
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage();
    page.setDefaultTimeout(4_000);
    const filterRequests = [];
    await page.route('https://partner-fixture.invalid/**', async route => {
      const url = new URL(route.request().url());
      if (url.pathname === '/grid') {
        const fields = new URLSearchParams(route.request().postData());
        filterRequests.push(fields.get('gridRequest[filter][PARTNERSHIP]'));
        return route.fulfill({ json: { status: 'success', errors: [], data: { additionalParams: {
          gridData: { ROWS: [] }, gridNavigation: { hasMore: false },
        } } } });
      }
      const body = url.pathname === '/app' ? `
        <div class="grid-1__wrapper" data-template-indicator="partner-implementation-request-list"></div>
        <button class="js-outer-filter" data-indicator="B24">Requests</button>
        <button class="js-outer-filter" data-indicator="QUALIFICATION">New Registration</button>
        <script>
          for (const tab of document.querySelectorAll('button')) {
            tab.addEventListener('click', () => fetch('/grid?action=sb:service.apiPublicData.Grid.getData', {
              method: 'POST', body: new URLSearchParams({ 'gridRequest[filter][PARTNERSHIP]': tab.dataset.indicator }),
            }));
          }
        </script>` : `
        <iframe src="/app" style="width:100%;height:300px"></iframe>
        <div class="bx-notice-main-wrapper bx-ninja" style="position:fixed;inset:0;z-index:10"></div>`;
      await route.fulfill({ contentType: 'text/html', body });
    });
    await page.goto('https://partner-fixture.invalid/', { waitUntil: 'load' });
    const frame = page.frame({ url: 'https://partner-fixture.invalid/app' });
    assert.ok(frame);

    for (const category of CATEGORIES) {
      await changeGridFilter(frame, () => clickCategoryTab(frame, category), { PARTNERSHIP: category.value });
    }
    assert.deepEqual(filterRequests, CATEGORIES.map(category => category.value));

    await page.locator('.bx-ninja').evaluate(overlay => { overlay.className = 'other-overlay'; });
    await assert.rejects(clickCategoryTab(frame, CATEGORIES[0]), /other-overlay.*intercepts pointer events/);
    assert.equal(filterRequests.length, 2);
  } finally {
    await browser.close();
  }
});
