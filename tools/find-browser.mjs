import assert from 'node:assert/strict';

export async function checkFind(page, base) {
  await page.goto(new URL('/', base).href);
  await page.keyboard.press('Control+k');
  await page.waitForURL('**/find/?focus=1');
  const input = page.locator('#term');
  assert.ok(await input.evaluate((el) => el === document.activeElement));
  await input.fill('ＷＡＶ');
  const visible = page.locator('[data-result]:visible');
  await page.locator('[data-scope="projects"]').click();
  assert.equal(await visible.count(), 1);
  assert.match(await visible.innerText(), /ToneWeft/);
  const share = page.url();
  await page.reload();
  assert.equal(await input.inputValue(), 'ＷＡＶ');
  assert.equal(page.url(), share);
  await page.locator('nav a[hreflang="en"]').click();
  await page.waitForURL('**/find/en/?q=*');
  assert.equal(await visible.count(), 1);
  await page.locator('[data-scope="pages"]').click();
  await input.fill('not-a-real-ttkk-result');
  assert.ok(await page.locator('#nothing').isVisible());
  await page.locator('#clear').click();
  await input.fill('课表');
  await page.locator('[data-scope="projects"]').click();
  assert.equal(await visible.count(), 1);
  assert.match(await visible.innerText(), /SlotMosaic/);
  await page.locator('#clear').click();
  await input.fill('53.428');
  const paragraph = page.locator('a[href*="/self-time/#reading-"]');
  assert.equal(await paragraph.count(), 1);
  assert.match(await paragraph.locator('mark').first().innerText(), /53\.428/);
  await paragraph.click();
  const fragment = new URL(page.url()).hash;
  assert.ok(await page.locator(fragment).isVisible());
}
