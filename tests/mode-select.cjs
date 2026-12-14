'use strict';
const assert=require('node:assert/strict');
const order=['free','dogfight','campaign','survival'];
module.exports=async(page,mode)=>{
  assert(order.includes(mode),'unknown game mode');
  await page.waitForSelector('.mode-card[data-open-mode]');
  let here=await page.locator('.mode-card').getAttribute('data-open-mode');
  for(let n=0;n<order.length&&here!==mode;n++){
    await page.keyboard.press('d');
    here=await page.locator('.mode-card').getAttribute('data-open-mode');
  }
  assert.equal(here,mode);
  await page.locator('.mode-card').press('Enter');
  await page.locator('#patrol-dialog[data-view="mode-rules"]').waitFor();
};
