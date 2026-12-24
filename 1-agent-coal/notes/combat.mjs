// contact sheet driver: strikes, deflects, rolls, and grabs frames
export default async (page, { sleep }) => {
  const W = (await page.evaluate(() => location.search)); await page.mouse.click(900, 500); await sleep(300);
  const st = () => page.evaluate(() => { const g = window.__coal, p = g.player, b = g.boss; return { m: g.mode, ps: p.state, hp: Math.round(p.hp), bs: b.state, an: b.an, bt: +b.t.toFixed(2), bhp: Math.round(b.hp), post: Math.round(b.post), d: +Math.hypot(p.pos.x - b.pos.x, p.pos.z - b.pos.z).toFixed(2) }; });
  await page.keyboard.down('KeyW'); await sleep(1300); console.log(JSON.stringify(await st())); await page.keyboard.up('KeyW');
  for (let i = 0; i < 4; i++) { await page.mouse.down(); await sleep(60); await page.mouse.up(); await sleep(330); } console.log(JSON.stringify(await st()));
  await page.keyboard.down('KeyD'); await page.keyboard.press('Space'); await sleep(500); await page.keyboard.up('KeyD'); await page.keyboard.down('KeyE'); await sleep(900); await page.keyboard.up('KeyE'); await sleep(500); console.log(JSON.stringify(await st()));
  await page.mouse.down({ button: 'right' }); await sleep(900); await page.mouse.up({ button: 'right' }); console.log(JSON.stringify(await st()));
};
