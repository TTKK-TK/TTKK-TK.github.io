import assert from 'node:assert/strict';

export async function checkShowcase(page, base) {
  await page.setViewportSize({width:320,height:780});
  for(const lang of ['zh','en']){
    await page.goto(new URL(lang==='en'?'/en/':'/',base).href);
    const featured=await page.locator('#projects .work-card h3').allTextContents();
    await page.locator('[data-featured-sequence]').click();
    await page.locator('#current-title:not(:empty)').waitFor();
    assert.equal(new URL(page.url()).pathname,lang==='en'?'/show/en/':'/show/');
    for(const [i,name] of featured.entries()){
      if(i)await page.locator('#next').click();
      assert.equal(await page.locator('#current-title').innerText(),name);
    }
  }
  await page.goto(new URL('/show/',base).href);
  const order=page.locator('#order li strong');
  await order.first().waitFor();
  assert.equal(await order.count(),3);
  await page.locator('#editor [data-takeaway]').click();
  assert.equal(new URL(await page.locator('#public-link').getAttribute('href')).origin,'https://ttkk-tk.github.io');
  assert.equal(new URL(page.url()).origin,new URL(base).origin);
  assert.equal(await page.locator('#qr-preview svg').count(),1);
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
  await fresh.locator('#current-title:not(:empty)').waitFor();
  assert.equal(await fresh.locator('#current-title').innerText(),'ToneWeft');
  assert.ok((await fresh.locator('#demo').getAttribute('href')).endsWith('/ToneWeft/'));
  await fresh.locator('#other').click();
  await fresh.waitForURL('**/show/en/**');
  await fresh.locator('#current-title:not(:empty)').waitFor();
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
