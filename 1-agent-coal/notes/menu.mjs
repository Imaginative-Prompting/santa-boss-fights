export default async (page, { sleep }) => { await sleep(300); await page.keyboard.press('KeyS'); await page.keyboard.press('ArrowDown'); await page.keyboard.press('Enter'); await sleep(900); };
