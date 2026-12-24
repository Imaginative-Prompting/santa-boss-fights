// Checks the rules that a recording can't show: what he remembers, both ways of starting over, the full-heat strike and the tips.
export default async (page, { sleep }) => {
  await page.waitForFunction(() => window.__coal && window.__coal.mode === 'fight', null, { timeout: 30000 });
  const r = await page.evaluate(async () => {
    const g = window.__coal, o = {}; g.frame = () => { }; const run = (s, until) => { for (let i = 0; i < s * 60; i++) { g.step(1 / 60); if (until && until()) return i / 60; } return -1; }; const key = c => { dispatchEvent(new KeyboardEvent('keydown', { code: c, bubbles: true })); }, up = c => dispatchEvent(new KeyboardEvent('keyup', { code: c, bubbles: true }));
    const die = n => { g.player.hp = 1; g.player.iv = 0; g.player.pos.set(g.boss.pos.x, 0, g.boss.pos.z + 2.4); g.boss.start(n); return run(6, () => g.mode === 'dead'); };
    o.died = die('sweepR'); o.reason = g.lastKill; o.autoAfter = run(8, () => g.mode === 'fight'); o.triesAfter = g.tries; o.fresh = [g.player.hp, g.boss.hp, g.player.cookies, g.boss.phase]; o.remembers = [g.learn, g.boss.next];
    let first = null; const st = g.boss.start.bind(g.boss); g.boss.start = n => { first ||= n; return st(n); }; g.player.pos.set(g.boss.pos.x, 0, g.boss.pos.z + 2.2); run(6, () => first); o.opensWith = first;
    run(3, () => g.boss.atk && g.boss.atk.hit.length && g.boss.atk.hit[0][0] - g.boss.t < .09); const c = document.querySelector('#c'); c.dispatchEvent(new MouseEvent('mousedown', { button: 2, bubbles: true })); run(.5); c.dispatchEvent(new MouseEvent('mouseup', { button: 2, bubbles: true })); dispatchEvent(new MouseEvent('mouseup', { button: 2, bubbles: true })); o.learnDeed = g.deeds.learn || 0; o.list = document.querySelector('#list').textContent;
    o.died2 = die('slam'); run(1.3); key('Enter'); o.keyAfter = run(3, () => g.mode === 'fight'); up('Enter'); o.tries3 = g.tries;
    run(1); g.boss.go('idle', .1); const p = g.boss.pos.clone(); g.boss.hurt(40, 10, p, p.clone().set(0, 0, 1), { hot: 3 }); o.flinch = g.boss.state; o.flinchFor = run(3, () => g.boss.state !== 'flinch'); o.then = g.boss.state;
    g.tips = {}; g.deeds = {}; o.tips = []; for (const n of ['gifts', 'hoho', 'nose', 'sweepR']) { g.boss.start(n); run(.3); o.tips.push(document.querySelector('#tip')?.textContent, getComputedStyle(document.querySelector('#tip')).opacity); }
    return o; });
  console.log(JSON.stringify(r, null, 1));
};
