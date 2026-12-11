// Record only actual application interactions in fresh, isolated Chrome profiles.
import { chromium, expect } from '@playwright/test';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const dir = path.dirname(fileURLToPath(import.meta.url));
const output = process.env.FILM_WORK || '/private/tmp/pindou-walkthrough';
const origin = process.env.DEMO_ORIGIN || 'http://127.0.0.1:3012';
const width = 1440, height = 900;
await mkdir(output, { recursive: true });
const browser = await chromium.launch({ channel: 'chrome' });
const errors = [];
const tracks = [];
const delay = ms => new Promise(resolve => setTimeout(resolve, ms));
const btn = (p, name) => p.getByRole('button', { name, exact: true });
const link = (p, name) => p.getByRole('link', { name, exact: true });
const tab = (p, name) => p.getByRole('tab', { name, exact: true });
const settle = () => delay(750);
async function track(id, pagePath = '/') {
  const ctx = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 1, recordVideo: { dir: output, size: { width, height } } });
  await ctx.addInitScript(() => {
    document.addEventListener('DOMContentLoaded', () => {
      const style = document.createElement('style');
      // Hide the development-only framework badge while filming the product.
      style.textContent = 'nextjs-portal{display:none!important}';
      document.head.append(style);
      const dot = document.createElement('div');
      dot.style.cssText = 'position:fixed;width:16px;height:16px;border-radius:50%;background:#d9ef8799;border:2px solid #183b2f;box-shadow:0 1px 6px #173a2b55;pointer-events:none;z-index:2147483640;left:-30px;top:-30px;';
      document.body.append(dot);
      window.addEventListener('pointermove', e => {dot.style.left = (e.clientX-8)+'px';dot.style.top = (e.clientY-8)+'px';}, true);
      window.addEventListener('pointerdown', () => dot.style.background = '#f6c842bb', true);
      window.addEventListener('pointerup', () => dot.style.background = '#d9ef8799', true);
    });
  });
  const epoch = Date.now();
  const p = await ctx.newPage();
  p.setDefaultTimeout(9000);
  p.on('pageerror', e => errors.push(e.message));
  const tr = { id, ctx, p, cues:[], time:() => (Date.now()-epoch)/1000 };
  tracks.push(tr);
  await p.goto(new URL(pagePath, origin).href);
  return tr;
}
function cue(t, en, zh) {t.cues.push({t:t.time(),en,zh});}
async function finish(t) {
  const end = t.time();
  const video = t.p.video();
  await t.ctx.close();
  const file = path.join(output, t.id+'.webm');
  await video.saveAs(file);
  await video.delete();
  await writeFile(path.join(output,t.id+'.json'),JSON.stringify({id:t.id, file:t.id+'.webm', cues:t.cues, end}, null, 2));
  console.log(t.id, 'captured', (end-t.cues[0].t).toFixed(1)+'s', t.cues.length, 'cues');
}
async function hit(l) {
  await l.scrollIntoViewIfNeeded();
  const r = await l.boundingBox(); if (!r) throw Error('Hidden target');
  await l.page().mouse.move(r.x+r.width/2,r.y+r.height/2,{steps:6});
  await delay(180); await l.click(); await delay(430);
}
const click = (p,name) => hit(btn(p,name));
const close = p => click(p,'Close dialog');
async function stage(p) {
  await expect(p.locator('canvas')).toBeVisible();
  await expect.poll(() => p.locator('canvas').evaluate(e=>e.clientHeight)).toBeGreaterThan(250);
  await settle();
}
async function point(p,x,y) {
  const c = p.locator('canvas'); await c.scrollIntoViewIfNeeded();
  const b=await c.boundingBox();
  return { x:b.x+b.width*x, y:b.y+b.height*y };
}
async function stroke(p, ax,ay,bx=ax,by=ay) {
  const a=await point(p,ax,ay), b=await point(p,bx,by);
  await p.mouse.move(a.x,a.y,{steps:8}); await delay(100);
  await p.mouse.down();
  if(ax !== bx || ay !== by) {
    for(let i=1;i<=12;i++) {
      await p.mouse.move(a.x+(b.x-a.x)*i/12, a.y+(b.y-a.y)*i/12);
      await delay(42);
    }
  }
  await p.mouse.up(); await delay(400);
}
async function active(p) {
  return p.evaluate(() => JSON.parse(localStorage.getItem('pindou.projects.v1') || '[]').find(pr => pr.id === localStorage.getItem('pindou.active')));
}
const swatch = (p,name) => hit(p.locator('.swatch-grid').getByRole('button',{name:'Select '+name,exact:true}));
async function image() {
  const t=await track('image'),p=t.p; await stage(p);
  cue(t,'Turn an image into a bead pattern.','也可以从图片开始，生成拼豆图案。');
  await click(p,'New creation'); await click(p,'Image to beads'); await settle();
  const chosen=p.waitForEvent('filechooser'); await hit(p.locator('.upload-zone')); await (await chosen).setFiles(path.resolve(dir,'../../../public/brand/avatar.png'));
  await expect(p.locator('.import-preview svg')).toBeVisible();
  cue(t,'Choose the board size and the number of colours.','选择拼豆板尺寸和颜色数量，查看转换效果。');
  await p.getByLabel('Board size').selectOption('24'); await settle(); await p.getByRole('dialog').getByRole('combobox').nth(1).selectOption('8');
  await hit(p.getByLabel('More contrast')); await delay(1100);
  await hit(p.getByRole('button',{name:/Bring it to the studio/})); await expect(p).toHaveURL(/\/create\//); await stage(p);
  await expect.poll(async()=> (await active(p))?.width).toBe(24);
  await delay(1400); await finish(t);
}
async function drawing() {
  const t=await track('drawing'),p=t.p; await stage(p);
  cue(t,'Start a blank board for freehand drawing.','新建空白拼豆板，自由绘制。');
  await click(p,'New creation'); await p.getByLabel('Project name').fill('Little window'); await click(p,'16 × 16'); await click(p,'Start creating'); await expect(p).toHaveURL(/\/create\//); await stage(p);
  await click(p,'Paint beads'); await click(p,'Top'); await settle();
  cue(t,'Draw a frame with Rectangle, then fill its centre.','用矩形工具画边框，再用填充工具为中心上色。');
  await swatch(p,'Forest'); await click(p,'Rectangle (R)'); await stroke(p,.448,.375,.552,.625);
  await expect.poll(async()=> (await active(p)).cells.filter(c=>c==='forest').length).toBeGreaterThan(8);
  await swatch(p,'Sea glass'); await click(p,'Fill (F)'); await stroke(p,.50,.50);
  await expect.poll(async()=> (await active(p)).cells.filter(c=>c==='mint').length).toBeGreaterThan(2);
  await expect.poll(async()=> (await active(p)).cells.filter(c=>c==='mint').length).toBeLessThan(180);
  cue(t,'Use Line and Pencil to add details. Mirror repeats your strokes.','用直线和画笔添加细节，镜像可同步绘制两侧。');
  await swatch(p,'Sunshine'); await click(p,'Line (L)'); await stroke(p,.45,.50,.55,.50);
  await click(p,'Pencil (B)'); await click(p,'Mirror (M)'); await stroke(p,.472,.405,.472,.595); await click(p,'Mirror (M)');
  await expect.poll(async()=> (await active(p)).cells.includes('yellow')).toBe(true);
  cue(t,'Sample a colour, erase a bead, and try Undo and Redo.','吸取已有颜色、擦除一颗拼豆，也可以撤销和重做。');
  await click(p,'Eyedropper (I)'); await stroke(p,.50,.50);
  await click(p,'Eraser (E)'); await stroke(p,.50,.50); await click(p,'Undo'); await click(p,'Redo');
  cue(t,'Select an area and move it with the arrow keys.','框选区域，按方向键移动。');
  await click(p,'Select (V)'); await stroke(p,.45,.375,.55,.625); await p.keyboard.press('ArrowRight'); await settle(); await click(p,'Clear selection');
  cue(t,'Switch to 3D, rotate the board and adjust the zoom.','切换 3D 视角，旋转拼豆板并调整缩放。');
  await click(p,'3D'); await click(p,'Pan / orbit (H)'); await stroke(p,.47,.51,.56,.54); await click(p,'Zoom in'); await click(p,'Zoom out'); await click(p,'Isometric'); await delay(900);
  await finish(t);
}
async function templates() {
  const t=await track('templates'),p=t.p; await stage(p);
  cue(t,'Choose a pattern from the template library.','从模板库挑选一个喜欢的图案。');
  await hit(link(p,'Templates')); await expect(p.locator('.preset-card')).toHaveCount(12); await delay(1700);
  await p.getByLabel('Search templates').pressSequentially('Pocket frog',{delay:120}); await expect(p.locator('.preset-card')).toHaveCount(1);
  await click(p,'Save Pocket frog on this device'); await click(p,'Preview Pocket frog'); await settle();
  cue(t,'Follow the guide one bead at a time, or edit the complete pattern.','可以按底图逐颗拼，也可以直接修改完整图案。');
  await hit(p.getByRole('dialog').getByRole('button',{name:'Follow pattern'})); await expect(p).toHaveURL(/\/create\//); await stage(p);
  await hit(tab(p,'Template')); await expect(p.getByText(/beads matched/)).toBeVisible(); await delay(950);
  await hit(link(p,'Templates')); await p.getByLabel('Search templates').fill('Pocket frog'); await click(p,'Make it yours'); await expect(p).toHaveURL(/\/create\//); await stage(p);
  await expect(p.locator('.workspace-status')).toContainText('402'); await delay(1300); await finish(t);
}
async function save() {
  const t=await track('save'),p=t.p; await stage(p);
  cue(t,'Try a new belly colour and undo it to keep the original frog.','为青蛙试换肚皮颜色，再撤销，保留原来的配色。');
  await click(p,'Paint beads'); await click(p,'Top'); await settle();
  await click(p,'All 36 colors'); await swatch(p,'Sunshine'); await click(p,'Fill (F)');
  const initial=(await active(p)).cells;
  await stroke(p,.5,.50); await expect.poll(async()=> (await active(p)).cells.includes('yellow')).toBe(true);
  await delay(900); await click(p,'Undo'); await expect.poll(async()=> (await active(p)).cells).toEqual(initial);
  await click(p,'Isometric');
  cue(t,'Switch between English and Chinese. Your design stays on the board.','中英文界面可以随时切换，作品会保留在拼豆板上。');
  await click(p,'切换到中文'); await expect(p.locator('html')).toHaveAttribute('lang','zh-CN'); await delay(1700);
  await click(p,'Switch to English'); await expect(p.locator('html')).toHaveAttribute('lang','en');
  cue(t,'Your work saves on this device. Open it again in My creations.','作品会自动保存在本机，可以从「我的作品」重新打开。');
  await expect(p.getByText('Saved on this device')).toBeVisible(); await hit(link(p,'My creations'));
  await expect(p.getByRole('heading',{name:'Pocket frog'})).toBeVisible();
  await click(p,'Duplicate Pocket frog'); await expect(p.getByRole('heading',{name:'Pocket frog (copy)'})).toBeVisible(); await settle();
  await hit(p.locator('article').filter({has:p.getByRole('heading',{name:'Pocket frog',exact:true})}).locator('.preset-picture')); await stage(p);
  await expect.poll(async()=> (await active(p)).cells).toEqual(initial);
  cue(t,'Review bead counts. Download the pattern, editable file and materials list.','查看用豆数量，导出图案、可编辑作品文件和材料清单。');
  await hit(tab(p,'Stats')); await delay(1000); await click(p,'Export');
  for (const prefix of ['Export PNG','Save project file','Material list']) {
    const download=p.waitForEvent('download'); await hit(p.getByRole('dialog').getByRole('button',{name:new RegExp('^'+prefix)}));
    const d=await download; await d.saveAs(path.join(output,d.suggestedFilename()));
  }
  await close(p); await delay(1200); await finish(t);
}
async function coop() {
  const t=await track('invite'),p=t.p; await stage(p);
  cue(t,'Open a shared table and send its invitation link to a friend.','创建共享拼豆桌，把邀请链接发给朋友。');
  await click(p,'Create together'); await p.getByLabel('Your name',{exact:true}).fill('Lin'); await click(p,'Open shared table');
  await expect(p).toHaveURL(/\/room\//); const invite=await p.getByLabel('Invitation link').inputValue(); await settle(); await close(p);
  const end=t.time();
  const u=await track('guest', invite),q=u.p;
  cue(u,'Your friend joins in a separate browser. Both makers share one board.','朋友在自己的浏览器加入，两个人可以一起拼同一块板。');
  await q.getByLabel('Your name',{exact:true}).fill('Alex'); await hit(q.getByRole('dialog').getByRole('button',{name:'Join table',exact:true}));
  await expect(q.getByText('2 at the table',{exact:true})).toBeVisible(); await stage(q); await click(q,'Top'); await settle();
  await click(q,'Take Bubblegum bead'); await stroke(q,.5,.50);
  await expect.poll(async()=> (await active(q)).cells).toEqual((await active(p)).cells);
  await delay(650);
  const guestEnd=u.time();
  cue(t,'Alex places a bead. Lin sees it live on the same design.','Alex 放上一颗豆，Lin 的拼豆板也会同步更新。');
  await click(p,'Top'); await settle();
  // A second guest edit after the cut makes the host's live update visible.
  const previous=(await active(p)).cells;
  await click(q,'Take Bubblegum bead'); await stroke(q,.53,.50);
  await expect.poll(async()=> (await active(p)).cells).not.toEqual(previous);
  await expect.poll(async()=> (await active(q)).cells).toEqual((await active(p)).cells);
  await delay(1400); await click(q,'Undo'); await click(q,'Undo');
  await delay(750); await expect.poll(async()=> (await active(p)).cells.filter(Boolean).length).toBe(402);
  cue(t,'Leave the table with a saved copy of the design.','离开共享桌时，保存一份自己的作品。');
  await click(p,'Leave with your own copy'); await expect(p).toHaveURL(/\/create\//); await stage(p); await delay(1050);
  await finish(u); await finish(t);
  for (const [id,update] of [['guest', {end:guestEnd}],['invite',{cut:[end,t.cues[1].t]}]]) {
    const f=path.join(output,id+'.json'); const data=JSON.parse(await readFile(f)); await writeFile(f,JSON.stringify({...data,...update},null,2));
  }
}
async function fusion() {
  const t=await track('fusion'),p=t.p; await stage(p);
  cue(t,'Fuse the design to see a digital preview of its finished surface.','点击熨烫，预览拼豆熔合后的数字效果。');
  await hit(p.getByRole('button',{name:/Fuse/}).last()); await expect(p.getByText('Freshly fused')).toBeVisible(); await delay(2100);
  cue(t,'Keep creating to change the design, then fuse it again.','可以回到编辑模式调整作品，再次预览熨烫效果。');
  await hit(p.getByRole('button',{name:'Keep creating'})); await delay(650);
  await click(p,'Fuse creation'); await expect(btn(p,'Order physical copies')).toBeVisible();
  cue(t,'Order copies opens the physical quote. Download its production brief.','点击订购实体作品查看报价，也可以下载制作说明。');
  await click(p,'Order physical copies'); await expect(p.getByRole('dialog')).toContainText('Order physical copies');
  const ready = p.waitForEvent('download');
  await click(p,'Download production brief');
  const brief = await ready;
  if (!brief.suggestedFilename().endsWith('-production.json')) throw Error('Unexpected production brief');
  await delay(1450); await finish(t);
}
async function startOptions() {
  const t=await track('options'),p=t.p; await stage(p);
  cue(t,'Start a daily pattern to follow its guide, or pick Surprise me.','「每日图案」提供跟拼底图，也可以让系统随机挑选。');
  await click(p,'New creation'); await click(p,'Daily pattern');
  await expect(p).toHaveURL(/\/create\//); await stage(p);
  await hit(tab(p,'Template')); await expect(p.getByText(/beads matched/)).toBeVisible(); await delay(850);
  await click(p,'New creation'); const prior=p.url(); await click(p,'Surprise me');
  await expect.poll(()=>p.url()).not.toBe(prior); await stage(p); await delay(850);
  await finish(t);
}
async function tables() {
  const t=await track('tables'),p=t.p; await stage(p);
  await click(p,'Pick & place'); await click(p,'Top'); await settle();
  cue(t,'Add a colour box. Pick up a bead and tap a peg to place it.','添加一个颜色盒，取出一颗拼豆，再点板上的位置放下。');
  await click(p,'Add box'); await click(p,'Add Pool blue box');
  const box=btn(p,'Take Pool blue bead');
  await hit(box); await expect(p.locator('.pickup-status')).toContainText('Holding Pool blue');
  await stroke(p,.50,.50); await expect.poll(async()=> (await active(p)).cells.includes('cyan')).toBe(true);
  cue(t,'Move a box by its handle. Shake it to spill beads, then tidy up.','拖动把手可以移动豆盒，快速晃动会洒出拼豆，点击整理即可清理。');
  const grip=btn(p,'Move Bubblegum box'); await grip.scrollIntoViewIfNeeded();
  const r=await grip.boundingBox(); const x=r.x+r.width/2, y=r.y+r.height/2;
  await p.mouse.move(x,y); await p.mouse.down(); await p.mouse.move(x,y+10); await p.mouse.move(x,y+60); await p.mouse.up();
  await expect(p.locator('.loose-bead')).toHaveCount(5); await delay(950);
  await click(p,'Tidy table'); await expect(p.locator('.loose-bead')).toHaveCount(0); await settle();
  await click(p,'Add box'); await click(p,'Put away Pool blue box');
  if(await btn(p,'Close dialog').isVisible()) await close(p);
  await expect(box).toHaveCount(0); await delay(550); await finish(t);
}
async function settings() {
  const t=await track('settings'),p=t.p; await stage(p);
  cue(t,'Set motion, sound and peg visibility. The help menu lists shortcuts.','在设置中调整动态效果、音效和板钉显示；帮助里有快捷键。');
  await click(p,'Studio settings'); await p.getByLabel('Motion effects').selectOption('reduced');
  const sound=p.getByRole('switch',{name:'Soft sounds'}); await hit(sound);
  const pegs=p.getByRole('switch',{name:'Show pegs'}); await hit(pegs); await hit(pegs); await close(p);
  await click(p,'Shortcuts & tips'); await expect(p.getByRole('dialog')).toBeVisible(); await delay(900); await close(p);
  cue(t,'Reopen an exported project file to edit a new copy.','重新导入已导出的作品文件，就能继续编辑一份新副本。');
  await click(p,'Export'); const picker=p.waitForEvent('filechooser');
  await hit(p.locator('.import-file')); await (await picker).setFiles(path.join(output,'Pocket frog.pindou.json'));
  await expect(p).toHaveURL(/\/create\//); await stage(p);
  await expect(btn(p,'Pocket frog (imported)')).toBeVisible();
  cue(t,'Rename your copy. Clear its board, then undo to bring it back.','给副本改名。清空拼豆板后，也可以撤销以恢复作品。');
  await click(p,'Pocket frog (imported)'); const name=p.getByLabel('Project name',{exact:true});
  await name.fill('Frog study'); await name.press('Enter'); await expect(btn(p,'Frog study')).toBeVisible();
  await click(p,'Clear board'); await hit(p.getByRole('dialog').getByRole('button',{name:'Clear board'}));
  await expect(p.locator('.workspace-status')).toContainText('0 beads'); await delay(650); await click(p,'Undo');
  await expect(p.locator('.workspace-status')).toContainText('402 beads'); await delay(900); await finish(t);
}
async function partner() {
  const t=await track('partner','/partner'),p=t.p;
  await expect(p.getByRole('heading',{name:'Artisan’s Nest',exact:true})).toBeVisible();
  cue(t,'Meet Artisan’s Nest, PinDou’s physical retail collaborator in Singapore.','认识 Artisan’s Nest，PinDou 在新加坡的实体零售合作伙伴。');
  await delay(2300); await click(p,'切换到中文'); await expect(p.locator('html')).toHaveAttribute('lang','zh-CN'); await delay(1700);
  cue(t,'Find the shop at Far East Plaza. PinDou handles the current test orders.','门店位于远东商业中心，目前测试订单由 PinDou 处理。');
  await p.locator('.partner-copy').scrollIntoViewIfNeeded(); await delay(2700);
  await finish(t);
}
const scenes={templates,image,drawing,save,coop,fusion,partner,options:startOptions,tables,settings};
try {
  for (const id of process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(scenes)) {
    await scenes[id]();
  }
  if(errors.length) throw Error(errors.join('\n'));
} catch (err) {
  const last = tracks.at(-1)?.p;
  if(last && !last.isClosed()) {
    await last.screenshot({path:path.join(output,'last-error.png')}).catch(()=>{});
    console.error('Studio status:', await last.locator('.workspace-status').textContent({ timeout: 500 }).catch(()=>''));
  }
  throw err;
} finally { await browser.close(); }
