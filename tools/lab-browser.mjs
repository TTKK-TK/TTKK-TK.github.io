import assert from 'node:assert/strict';

export async function checkLabHub(page, base) {
  for (const locale of ['', 'en/']) {
    const url = new URL('/lab/' + locale, base);
    await page.goto(url.href);
    const links = await page
      .locator('.lab-cards a.try')
      .evaluateAll((nodes) => nodes.map((a) => a.href));
    assert.equal(links.length, 6);
    const cases = [
      ['field/', '#cells', /^15$/],
      ['prints/', '#caption', /330°/],
      ['score/', '#inspector', /95\.87/],
      ['routes/', '#latency', /^12$/],
    ];
    for (const [name, selector, expected] of cases) {
      const link = links.find((raw) => new URL(raw).pathname === '/' + name + locale);
      assert.ok(link);
      await page.goto(link);
      await page.waitForFunction(
        ([selector, source]) =>
          new RegExp(source).test(document.querySelector(selector)?.textContent.trim() || ''),
        [selector, expected.source]
      );
    }
    assert.ok(links.some((raw) => new URL(raw).pathname === '/jitter/' + locale));
    await page.goto(url.href);
    assert.ok(await page.locator('a[href="/bench/' + locale + '"]').isVisible());
  }
}
