import assert from 'node:assert/strict';

export async function checkShowcase(page, base) {
  await page.setViewportSize({width:320,height:780});
  await page.goto(new URL('/show/',base).href);
  const order=page.locator('#order li strong');
  assert.equal(await order.count(),3);
  await page.locator('[data-preset="toneweft,framequarry"]').click();
  assert.deepEqual(await order.allTextContents(),['ToneWeft','FrameQuarry']);
  await page.locator('[data-item="framequarry"][data-action="up"]').click();
  assert.deepEqual(await order.allTextContents(),['FrameQuarry','ToneWeft']);
  await page.locator('input[value="basinsketch"]').check();
  await page.locator('[data-start]').click();
  assert.equal(await page.locator('#current-title').innerText(),'FrameQuarry');
  await page.keyboard.press('ArrowRight');
  assert.equal(await page.locator('#current-title').innerText(),'ToneWeft');
  const share=page.url();
  const fresh=await page.context().newPage();
  await fresh.goto(share);
  assert.equal(await fresh.locator('#current-title').innerText(),'ToneWeft');
  assert.ok((await fresh.locator('#demo').getAttribute('href')).endsWith('/ToneWeft/'));
  await fresh.locator('#other').click();
  assert.equal(await fresh.locator('html').getAttribute('lang'),'en');
  assert.equal(await fresh.locator('#current-title').innerText(),'ToneWeft');
  await fresh.locator('[data-edit]').click();
  assert.deepEqual(await fresh.locator('#order li strong').allTextContents(),['FrameQuarry','ToneWeft','BasinSketch']);
  await fresh.close();
  await page.goto(new URL('/show/?pick=bad,bad,routes,routes&step=910',base).href);
  assert.ok(await page.locator('#next').isDisabled());
  assert.ok(await page.locator('#previous').isDisabled());
  await page.locator('[data-edit]').click();
  await page.locator('[data-action="remove"]').click();
  assert.ok(await page.locator('[data-start]').isDisabled());
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  await page.setViewportSize({width:1440,height:940});
}
