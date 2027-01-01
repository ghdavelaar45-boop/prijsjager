'use strict';
// Real-browser regression test for the public UI. Uses the Chrome already
// installed on a GitHub-hosted runner; no additional packages or paid tools.
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');
const { spawn } = require('node:child_process');
const { setTimeout: delay } = require('node:timers/promises');

const root = path.resolve(__dirname, '..');
const live = process.argv.includes('--live');
const gapsOnly = process.argv.includes('--coverage-gaps');
const visualAudit = process.argv.includes('--visual-audit');
const liveOrigin = 'https://www.mijnkoophelder.nl';
const mime = { '.html': 'text/html; charset=utf-8', '.js': 'application/javascript',
  '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml',
  '.png': 'image/png', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.mp4': 'video/mp4' };

async function until(fn, description, ms = 90000) {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    const result = await fn();
    if (result) return result;
    await delay(200);
  }
  throw new Error('Timed out: ' + description);
}

function serve() {
  return http.createServer(async (req, res) => {
    try {
      const name = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
      const relative = name === '/' ? '/index.html' : name;
      const auditPage = visualAudit && /^\/(?:acer|bax|coolblue|ep|expert|hobo|yorcom|reels|panasonic-sd-r2530kxe|index-1)\.html$/.test(relative);
      // Expose only the static website, never repository configuration or credentials.
      if ((!auditPage && !/^\/(?:index\.html|lg\.html|audioshop\.html|accessoires\.html|black-friday\.html|pastcheck-exact\.html|contact-privacy\.html|auteursrecht\.html|koptelefoon-kiezen\.html|[a-z]+-vergelijken\.html|coolblue-prices\.json|(?:assets|data)\/)/.test(relative))
          || relative.split('/').some(s => s === '..' || s.startsWith('.'))) {
        res.writeHead(404).end(); return;
      }
      const file = path.resolve(root, '.' + relative);
      if (!file.startsWith(root + path.sep)) { res.writeHead(404).end(); return; }
      const data = await fs.readFile(file);
      res.writeHead(200, { 'Content-Type': mime[path.extname(file)] || 'application/octet-stream',
        'Cache-Control': 'no-store' }).end(data);
    } catch { res.writeHead(404).end(); }
  });
}

async function connect(url) {
  const socket = new WebSocket(url);
  await new Promise((resolve, reject) => {
    socket.addEventListener('open', resolve, { once: true });
    socket.addEventListener('error', reject, { once: true });
  });
  let serial = 0;
  const pending = new Map();
  socket.addEventListener('message', event => {
    const message = JSON.parse(event.data);
    if (!pending.has(message.id)) return;
    const { resolve, reject, timer } = pending.get(message.id);
    pending.delete(message.id); clearTimeout(timer);
    if (message.error) reject(new Error(message.error.message));
    else resolve(message.result);
  });
  socket.addEventListener('close', () => {
    for (const { reject, timer } of pending.values()) {
      clearTimeout(timer); reject(new Error('Chrome connection closed'));
    }
    pending.clear();
  });
  return {
    send(method, params = {}) {
      const id = ++serial;
      return new Promise((resolve, reject) => {
        const timer = setTimeout(() => {
          pending.delete(id); reject(new Error('Chrome command timeout: ' + method));
        }, 30000);
        pending.set(id, { resolve, reject, timer });
        socket.send(JSON.stringify({ id, method, params }));
      });
    },
    close() { socket.close(); }
  };
}

async function evaluate(cdp, fn, ...args) {
  const result = await cdp.send('Runtime.evaluate', {
    expression: '(' + fn.toString() + ')(...' + JSON.stringify(args) + ')',
    returnByValue: true, awaitPromise: true
  });
  if (result.exceptionDetails) throw new Error(result.exceptionDetails.exception?.description || result.exceptionDetails.text);
  return result.result.value;
}

function layout(selectors) {
  const viewport = document.documentElement.clientWidth;
  const elements = selectors.map(selector => {
    const el = document.querySelector(selector);
    if (!el) return { selector, missing: true };
    const box = el.getBoundingClientRect();
    return { selector, left: box.left, right: box.right, height: box.height,
      width: box.width, font: Number.parseFloat(getComputedStyle(el).fontSize) };
  });
  return { viewport, innerWidth, scrollWidth: document.documentElement.scrollWidth, elements };
}

function fits(result, width, label) {
  assert(result.viewport >= width - (width < 700 ? 1 : 20) && result.viewport <= width,
    label + ': real CSS viewport ' + result.viewport);
  assert(result.innerWidth <= width + 1 && result.scrollWidth <= result.viewport + 1,
    label + ': horizontal page overflow ' + JSON.stringify(result));
  for (const box of result.elements) {
    assert(!box.missing && box.width > 0 && box.height > 0 && box.left >= -1
      && box.right <= width + 1 && box.font >= 12, label + ': unusable element ' + JSON.stringify(box));
  }
}

async function check(cdp, origin, width, height) {
  const mobile = width < 700;
  await cdp.send('Page.navigate', { url: 'about:blank' });
  await cdp.send('Emulation.setDeviceMetricsOverride', {
    width, height, deviceScaleFactor: 1, mobile, screenWidth: width, screenHeight: height
  });
  await cdp.send('Emulation.setTouchEmulationEnabled', { enabled: mobile });
  await cdp.send('Page.navigate', { url: origin + '/?pagina=producten&categorie=Keukenapparatuur' });
  await until(() => evaluate(cdp, () => window.koopHelderSearchReady === true &&
    [...(document.querySelector('#mainCatalogType')?.options || [])].some(o => o.value === 'Vaatwassers')),
    'kitchen catalogue at ' + width);
  fits(await evaluate(cdp, layout, ['#sectionTitle', '#sectionMenu', '#catalogSearch',
    '#mainCatalogShop', '#mainCatalogType', '#resetFilters', '#grid .product h3']), width, 'catalogue');
  if(width>900){
    const group=await evaluate(cdp,()=>{const a=document.querySelector('#brandMenu').getBoundingClientRect(),b=document.querySelector('.fullCatalogFilters').getBoundingClientRect();return {left:a.left,right:a.right,filterLeft:b.left,filterRight:b.right,filterGrid:getComputedStyle(document.querySelector('.kh-filter-panel')).gridTemplateColumns.split(' ').length};});
    assert(group.right<=group.filterLeft+1&&group.filterGrid===2,'brand and retailer/type filters share desktop row');
  }

  const filtered = await evaluate(cdp, () => {
    const pick = (id, value) => {
      const el = document.getElementById(id);
      el.value = value;
      el.dispatchEvent(new Event('change', { bubbles: true }));
    };
    pick('mainCatalogType', 'Vaatwassers');
    pick('mainCatalogShop', 'ep');
    return { type: document.getElementById('mainCatalogType').value,
      shop: document.getElementById('mainCatalogShop').value,
      count: document.getElementById('count').innerText,
      cards: document.querySelectorAll('#grid .product').length };
  });
  assert.equal(filtered.type, 'Vaatwassers', 'available subtype must remain after shop change');
  assert.equal(filtered.shop, 'ep');
  assert(filtered.cards > 0 && /^[1-9]/.test(filtered.count), 'EP dishwasher offers must be visible');
  fits(await evaluate(cdp, layout, ['#mainCatalogShop', '#mainCatalogType',
    '#grid .product .detailBtn']), width, 'filtered catalogue');
  await evaluate(cdp, () => document.querySelector('#grid .product .detailBtn').click());
  await until(() => evaluate(cdp, () => Boolean(document.querySelector('#modalTitle')?.innerText)
    && !document.getElementById('detailModal').classList.contains('hidden')), 'product details');
  fits(await evaluate(cdp, layout, ['#modalTitle', '#closeModal', '#detailModal .modalPhoto',
    '#detailModal .kh-detail-offers', '#detailModal .kh-detail-offers .shopBtn']), width, 'product details');
  // A product image loads asynchronously. Wait for a real image or its explicit fallback.
  await until(() => evaluate(cdp, () => {
    const photo = document.querySelector('#detailModal .modalPhoto');
    return photo?.complete && photo.naturalWidth > 0;
  }), 'product detail photo or explicit fallback', 30000);
  const details = await evaluate(cdp, () => {
    const photo = document.querySelector('#detailModal .modalPhoto');
    return { name: document.querySelector('#modalTitle').innerText,
      imageLoaded: photo.complete && photo.naturalWidth > 0,
      placeholder: photo.getAttribute('src')?.includes('productfoto-ontbreekt'),
      links: [...document.querySelectorAll('#detailModal .kh-detail-offers .shopBtn')]
        .some(link => link.href.includes('16964_') && link.href.includes('_518245_')) };
  });
  assert(!/flex holder|bestekmand|glazenrek/i.test(details.name),'dishwasher accessory must not be shown as a complete dishwasher');
  assert(details.name && details.links && details.imageLoaded, 'detail must show product identity and official TradeTracker site ID');
  await evaluate(cdp, () => document.getElementById('closeModal').click());
  await until(() => evaluate(cdp, () => !document.getElementById('sectionOverlay').classList.contains('hidden')
    && document.getElementById('detailModal').classList.contains('hidden')), 'return to filtered catalogue');
  const returned = await evaluate(cdp, () => ({
    shop: document.getElementById('mainCatalogShop').value,
    type: document.getElementById('mainCatalogType').value
  }));
  assert.deepEqual(returned, { shop: 'ep', type: 'Vaatwassers' }, 'back must retain the filters');
  const comparison=await evaluate(cdp,()=>{const choose=i=>document.querySelectorAll('#grid .product .actions button:nth-child(2)')[i].click();choose(0);choose(1);document.querySelector('#showCompare').click();return !!document.querySelector('#sectionBody .kh-compare-differences')});
  assert(comparison,'comparison control opens from product selection');
  fits(await evaluate(cdp,layout,['#sectionTitle','.kh-compare-differences','.kh-compare-scroll']),width,'comparison controls');
  const differences=await evaluate(cdp,()=>{const labels=()=>[...document.querySelectorAll('.kh-compare-matrix tbody tr th')].map(e=>e.innerText);const before=labels();document.querySelector('.kh-compare-differences').click();const after=labels(),pressed=document.querySelector('.kh-compare-differences').getAttribute('aria-pressed');document.querySelector('.kh-compare-differences').click();return {before,after,pressed,restored:labels()}});
  assert(differences.before.includes('Categorie')&&!differences.after.includes('Categorie')&&differences.after.includes('Productprijs')&&differences.after.includes('Voorraad')&&differences.after.includes('Naar de winkel')&&differences.pressed==='true','difference toggle only hides equal confirmed features');
  assert.deepEqual(differences.restored,differences.before,'show all restores rows');
  await evaluate(cdp,()=>document.querySelector('.kh-compare-toolbar a').click());
  await until(()=>evaluate(cdp,()=>!!document.querySelector('#sectionBody #producten #catalogSearch')),'return from comparison to products');
  await evaluate(cdp,()=>document.querySelector('#clearCompare').click());

  await evaluate(cdp, () => document.getElementById('resetFilters').click());
  const reset = await evaluate(cdp, () => [document.getElementById('mainCatalogShop').value,
    document.getElementById('mainCatalogType').value]);
  assert.deepEqual(reset, ['', ''], 'reset filters');
  await evaluate(cdp,()=>{const input=document.querySelector('#catalogSearch');input.value='sony wh1000xm5';input.dispatchEvent(new Event('input',{bubbles:true}));});
  await until(()=>evaluate(cdp,()=>[...document.querySelectorAll('#grid .product h3')].some(h=>/wh[- ]?1000xm5/i.test(h.innerText))),'hyphen-tolerant model search');
  fits(await evaluate(cdp,layout,['#catalogSearch','#grid .product h3']),width,'model search results');

  // Explicit category features: choose 5G from phone source titles, then verify every result.
  await evaluate(cdp,()=>{document.querySelector('#resetFilters').click();[...document.querySelectorAll('#categories button')].find(e=>e.innerText==='Smartphones').click();});
  await until(()=>evaluate(cdp,()=>[...document.querySelector('#catalogFeature').options].some(o=>o.value==='Mobiel netwerk: 5G')),'5G feature available');
  const feature=await evaluate(cdp,()=>{const f=document.querySelector('#catalogFeature');f.value='Mobiel netwerk: 5G';f.dispatchEvent(new Event('change',{bubbles:true}));return {state:document.querySelector('#activeCatalogFilters').innerText,names:[...document.querySelectorAll('#grid .product h3')].map(e=>e.innerText)};});
  assert(feature.state.includes('5G') && feature.names.length>0 && feature.names.every(name=>/\b5G\b(?!\s*Hz)/i.test(name)),'5G matches confirmed source titles only');
  fits(await evaluate(cdp,layout,['#catalogFeature','#grid .product .catalogTotal']),width,'feature filter and price');
  const totals=await evaluate(cdp,()=>{const sort=document.querySelector('#sort');sort.value='total';sort.dispatchEvent(new Event('change',{bubbles:true}));return [...document.querySelectorAll('#grid .product .catalogTotal')].map(e=>e.dataset.total===undefined?null:Number(e.dataset.total));});
  assert(totals.length>0 && totals.every((value,i)=>!i||(totals[i-1]??Infinity)<=(value??Infinity)),'known totals first, ascending');
  fits(await evaluate(cdp,layout,['#sort','#catalogOrderNote','#grid .product .catalogTotal']),width,'total price control');
  await evaluate(cdp,()=>{document.querySelector('#resetFilters').click();const shop=document.querySelector('#mainCatalogShop');shop.value='mobielnl';shop.dispatchEvent(new Event('change',{bubbles:true}));});
  const mobileOffers=await evaluate(cdp,()=>[...document.querySelectorAll('#grid .product')].map(e=>e.querySelector('h3').innerText+'|'+e.querySelector('.price').innerText+'|'+e.querySelector('.catalogTotal').innerText));
  if(mobileOffers.length)assert(new Set(mobileOffers).size===mobileOffers.length,'duplicate identical Mobiel.nl listings condensed');
  await evaluate(cdp,()=>document.querySelector('#resetFilters').click());

  // Verify a standalone shop page in the same real mobile/desktop viewport,
  // including its direct product details route and existing merchant link.
  await cdp.send('Page.navigate', { url: origin + '/lg.html' });
  await until(() => evaluate(cdp, () => !document.getElementById('accessoryQuery')?.disabled &&
    !!document.querySelector('#accessoryCatalog .card a[href^="/?product="]')), 'LG storefront at ' + width);
  fits(await evaluate(cdp, layout, ['#accessoryQuery', '#accessoryType', '#accessorySort',
    '#accessoryCatalog .card h2', '#accessoryCatalog .card a.primary',
    '#accessoryCatalog .card a[href^="/?product="]']), width, 'LG storefront');
  const example = await evaluate(cdp, () => {
    const card = document.querySelector('#accessoryCatalog .card');
    const link = card.querySelector('a.primary'), detail = card.querySelector('a[href^="/?product="]');
    const u = new URL(link.href), d = new URL(detail.href);
    return { name: card.querySelector('h2').innerText, detail: d.pathname+d.search,
      id: d.searchParams.get('product'), publisher: u.searchParams.get('a'), merchant: u.searchParams.get('m'),
      merchantId: u.searchParams.get('p'), sponsored: link.rel.includes('sponsored')&&link.rel.includes('nofollow') };
  });
  assert(example.name && example.id === example.merchantId && example.publisher === '3124230'
    && example.merchant === '104943' && example.sponsored, 'LG link identity');
  await cdp.send('Page.navigate', { url: origin + example.detail });
  await until(() => evaluate(cdp, () => Boolean(document.querySelector('#modalTitle')?.innerText)
    && !document.getElementById('detailModal').classList.contains('hidden')), 'LG product detail route');
  const linked = await evaluate(cdp, () => ({name: document.querySelector('#modalTitle').innerText,
    lg: [...document.querySelectorAll('#detailModal .kh-detail-offers .shopBtn')].some(a=>a.href.includes('m=104943')&&a.href.includes('a=3124230'))}));
  assert.equal(linked.name, example.name, 'standalone details must open the named product');
  assert(linked.lg, 'standalone detail keeps the official LG offer');
  fits(await evaluate(cdp, layout, ['#modalTitle', '#detailModal .kh-detail-offers', '#closeModal']), width, 'LG details');
  console.log(JSON.stringify({ mode: live ? 'live' : 'local', width, height, filtered, details, shopDetail: linked,
    back: 'ok', reset: 'ok', overflow: false }));
}

async function checkAudioshop(cdp,origin,width,height) {
  await cdp.send('Page.navigate',{url:origin+'/'});
  await until(()=>evaluate(cdp,()=>location.pathname==='/'&&!location.search&&!location.hash&&document.readyState==='complete'&&typeof window.KHOfferPolicy?.loadData==='function'&&document.querySelector('#homeContent')?.getBoundingClientRect().width>0),'visible homepage shared offer policy is loaded');
  const expected=await evaluate(cdp,async()=>{
    const policy=window.KHOfferPolicy;
    if(!policy)throw Error('Missing shared homepage offer policy');
    const data=await policy.loadData();
    return policy.selectBanners(data,Date.now()).map(x=>({key:x.id||'sale:'+x.shop,href:policy.actionHref(x)}));
  });
  await until(()=>evaluate(cdp,expected=>{
    const rendered=[...document.querySelectorAll('#kh-acties .khDeal')].map(a=>({key:a.dataset.actionKey,href:a.querySelector('a').getAttribute('href')}));
    return JSON.stringify(rendered)===JSON.stringify(expected);
  },expected),'actual homepage actions match overview eligibility');
  if(expected.length)fits(await evaluate(cdp,layout,['#kh-acties h2','#kh-acties .khDeal','#kh-acties .khDeal a']),width,'homepage offer cards');

  // Homepage-specific identity and balanced groups, without losing any shops.
  fits(await evaluate(cdp,layout,['.kh-home-location','.hero.kh-start h1','#zoek','#searchForm button','.kh-photo-tile','.kh-more-categories a','#winkeloverzicht .shopBrowseCard']),width,'recognisable homepage');
  const home=await evaluate(cdp,()=>({
    label:document.querySelector('.kh-home-location').textContent,
    hero:getComputedStyle(document.querySelector('.kh-start-head')).backgroundImage,
    offers:document.querySelector('#kh-acties .khDealGrid')?getComputedStyle(document.querySelector('#kh-acties .khDealGrid')).gridTemplateColumns.split(' ').length:0,
    categories:document.querySelectorAll('.kh-photo-home nav a').length,
    colors:[...document.querySelectorAll('#winkeloverzicht .shopBrowseAction')].map(e=>getComputedStyle(e).backgroundColor)
  }));
  assert.equal(home.label,'Startpagina');
  assert(home.hero.includes('gradient'),'recognisable welcome surface');
  if(expected.length)assert.equal(home.offers,width>900?3:width>600?2:1,'responsive offer columns');
  assert.equal(home.categories,14,'six photo cards, seven additional categories and all products');
  assert.equal(home.colors.length,12,'all twelve store cards retained');
  assert.equal(new Set(home.colors).size,1,'consistent homepage shop buttons');
  const footerLayout=await evaluate(cdp,()=>({
    columns:[...document.querySelectorAll('#footer .footerColumn')].map(e=>e.querySelectorAll('a').length),
    grid:getComputedStyle(document.querySelector('#footer .footerLayout')).gridTemplateColumns.split(' ').length,
    overflow:document.documentElement.scrollWidth>document.documentElement.clientWidth
  }));
  assert.deepEqual(footerLayout.columns,[8,7,7],'all 22 footer links in three balanced groups');
  assert.equal(footerLayout.grid,width>900?4:width>600?3:width>340?2:1,'responsive footer columns including identity');
  assert(!footerLayout.overflow,'footer must not overflow page');
  fits(await evaluate(cdp,layout,['#footer .footerColumn h3','#footer a[href="/monitoren-vergelijken.html"]','#footer a[href="/?pagina=contact#copyrightNotice"]']),width,'compact footer');

  await evaluate(cdp,()=>[...document.querySelectorAll('.kh-more-categories a')].find(a=>a.textContent==='Drones').click());
  await until(()=>evaluate(cdp,()=>new URLSearchParams(location.search).get('categorie')==='Drones'&&document.body.classList.contains('sectionPageOpen')&&document.querySelector('.hero.kh-start').hidden),'homepage secondary category opens correct catalog');
  await evaluate(cdp,()=>document.querySelector('header .brand').click());
  await until(()=>evaluate(cdp,()=>!location.search&&!document.body.classList.contains('sectionPageOpen')&&!document.querySelector('.hero.kh-start').hidden&&document.querySelector('.kh-home-location').getBoundingClientRect().height>0),'logo returns to recognisable homepage');


  await cdp.send('Page.navigate',{url:origin+'/?pagina=favorieten'});
  await until(()=>evaluate(cdp,()=>document.querySelector('#sectionBody #favoritePanel .kh-watch-browse a')?.getBoundingClientRect().height>0),'saved-products browse link');
  const foot=await evaluate(cdp,()=>{const f=document.querySelector('#footer').getBoundingClientRect();return {bottom:f.bottom+scrollY,viewport:innerHeight,height:document.documentElement.scrollHeight,overflow:document.documentElement.scrollWidth>document.documentElement.clientWidth};});
  assert(foot.bottom>=foot.viewport-2&&Math.abs(foot.bottom-foot.height)<=3&&!foot.overflow,'saved-products footer ends at viewport or document bottom '+JSON.stringify(foot));
  await evaluate(cdp,()=>document.querySelector('#sectionBody #favoritePanel .kh-watch-browse a').click());
  await until(()=>evaluate(cdp,()=>new URLSearchParams(location.search).get('pagina')==='producten'&&!!document.querySelector('#sectionBody #producten')),'saved products browse opens catalogue');
  await cdp.send('Page.navigate',{url:origin+'/#winkeloverzicht'});
  await until(()=>evaluate(cdp,()=>!!document.querySelector('#winkeloverzicht a[href="/audioshop.html"]')), 'Audioshop store card');
  fits(await evaluate(cdp,layout,['#winkeloverzicht a[href="/audioshop.html"]']),width,'Audioshop shop card');
  await evaluate(cdp,()=>document.querySelector('#winkeloverzicht a[href="/audioshop.html"]').click());
  await until(()=>evaluate(cdp,()=>document.body.dataset.shop==='audioshop'&&!document.querySelector('#accessoryQuery')?.disabled&&!!document.querySelector('#accessoryCatalog .card a.primary')),'Audioshop catalogue');
  fits(await evaluate(cdp,layout,['#accessoryQuery','#accessoryType','#accessorySort','#accessoryCatalog .card h2','#accessoryCatalog .card a.primary']),width,'Audioshop catalogue');
  const sample=await evaluate(cdp,()=>{
    const card=document.querySelector('#accessoryCatalog .card'),link=card.querySelector('a.primary'),detail=card.querySelector('a[href^="/?product="]');
    return {name:card.querySelector('h2').innerText,url:link.href,rel:link.rel,detail:detail?.getAttribute('href')};
  });
  const url=new URL(sample.url);assert.equal(url.host,'www.audioshop.nl');assert.equal(url.pathname,'/website/Includes/TradeTracker/index.php');assert.equal(url.searchParams.get('tt'),'20790_1687778_518245_');assert.equal(new URL(url.searchParams.get('r')).host,'www.audioshop.nl');assert(sample.rel.includes('sponsored'));
  assert(sample.detail,'Direct product detail required');
  await cdp.send('Page.navigate',{url:origin+sample.detail});
  await until(()=>evaluate(cdp,()=>!!document.querySelector('#modalTitle')?.innerText&&!document.getElementById('detailModal').classList.contains('hidden')),'Audioshop product details');
  const result=await evaluate(cdp,()=>({name:document.querySelector('#modalTitle').innerText,link:[...document.querySelectorAll('#detailModal .kh-detail-offers .shopBtn')].some(a=>a.href.includes('20790_1687778_518245_'))}));
  assert.equal(result.name,sample.name);assert(result.link);fits(await evaluate(cdp,layout,['#modalTitle','#closeModal','#detailModal .kh-detail-offers']),width,'Audioshop details');
  console.log('Audioshop viewport '+width+': shop card, catalogue and direct product detail verified');
}

// Coverage missed in the previous release checks: the standalone accessory
// catalogue, guide shortcuts and published promotions on both screen sizes.
async function checkVideos(cdp,slug,expected,mobile) {
  const selector='video[data-kh-sfeer]';
  await until(()=>evaluate(cdp,()=>[...document.querySelectorAll('video[data-kh-sfeer]')].every(v=>!!v.closest('button.kh-sfeer-toggle:not([disabled])'))),'video controls enabled '+slug);
  const videos=await evaluate(cdp,()=>[...document.querySelectorAll('main video')].map(v=>{const r=v.getBoundingClientRect();return {name:new URL(v.querySelector('source').src).pathname.split('/').pop().replace('.mp4',''),local:new URL(v.querySelector('source').src).origin===location.origin,poster:new URL(v.poster).origin===location.origin,muted:v.muted,controls:v.controls||v.hasAttribute('controls'),inline:v.playsInline,clean:v.disablePictureInPicture&&v.disableRemotePlayback,button:!!v.closest('button.kh-sfeer-toggle:not([disabled])'),label:!!v.closest('button')?.getAttribute('aria-label'),width:r.width,height:r.height};}));
  assert.deepEqual(videos.map(v=>v.name),expected,'approved video selection '+slug);
  for(const [i,v] of videos.entries()){
    assert(v.local&&v.poster&&v.muted&&!v.controls&&v.inline&&v.clean&&v.button&&v.label,'video source, no native player chrome, tap control and mute '+slug);
    assert(v.width>0&&v.height>0&&v.width<=(mobile?361:321)&&v.height<=(mobile?146:191),'compact video '+slug+' '+JSON.stringify(v));
    await evaluate(cdp,i=>document.querySelectorAll('video[data-kh-sfeer]')[i].scrollIntoView({block:'center'}),i);
    await delay(350);
    // When two clips share a desktop row, only one autoplays; start the other by its own control.
    await evaluate(cdp,i=>{const v=document.querySelectorAll('video[data-kh-sfeer]')[i];if(v.paused)v.closest('button').click();},i);
    await until(()=>evaluate(cdp,i=>{const v=document.querySelectorAll('video[data-kh-sfeer]')[i];return !v.paused&&v.currentTime>0&&v.videoWidth===640&&!v.error&&[...document.querySelectorAll('video[data-kh-sfeer]')].filter(v=>!v.paused).length===1;},i),'silent single video plays '+slug+' '+i,20000);
    await evaluate(cdp,i=>document.querySelectorAll('.kh-sfeer-toggle')[i].click(),i);
    await until(()=>evaluate(cdp,i=>document.querySelectorAll('video[data-kh-sfeer]')[i].paused&&document.querySelectorAll('.kh-sfeer-toggle')[i].getAttribute('aria-label').startsWith('Speel af:'),i),'tap pauses '+slug,10000);
    await delay(350);
    assert(await evaluate(cdp,i=>document.querySelectorAll('video[data-kh-sfeer]')[i].paused,i),'manual pause persists '+slug);
    await evaluate(cdp,i=>document.querySelectorAll('.kh-sfeer-toggle')[i].click(),i);
    await until(()=>evaluate(cdp,i=>!document.querySelectorAll('video[data-kh-sfeer]')[i].paused&&document.querySelectorAll('.kh-sfeer-toggle')[i].getAttribute('aria-label').startsWith('Pauzeer:'),i),'tap resumes '+slug,10000);
    await evaluate(cdp,()=>{const spacer=document.createElement('div');spacer.style.height='150vh';document.body.append(spacer);window.scrollTo(0,document.documentElement.scrollHeight);});
    await until(()=>evaluate(cdp,()=>[...document.querySelectorAll('video[data-kh-sfeer]')].every(v=>v.paused)),'all videos pause out of view '+slug,10000);
  }
}
async function checkCoverageGaps(cdp, origin, width, height) {
  const mobile = width < 700;
  await cdp.send('Page.navigate', {url:'about:blank'});
  await cdp.send('Emulation.setDeviceMetricsOverride', {
    width, height, deviceScaleFactor:1, mobile, screenWidth:width, screenHeight:height
  });
  await cdp.send('Emulation.setTouchEmulationEnabled', {enabled:mobile});
  const footer = () => {
    const imageRights='Foto’s en videobeelden dienen ter illustratie en worden gebruikt overeenkomstig de toepasselijke gebruiksrechten en licentievoorwaarden. Intellectuele eigendomsrechten berusten bij de betreffende rechthebbenden.';
    return !!document.querySelector('footer') && !document.querySelector('footer').innerText.includes('Advertentielinks:')
      && document.querySelectorAll('footer .kh-image-rights').length===0
      && !!document.querySelector('footer a[href="/?pagina=contact#copyrightNotice"]')
      && !document.querySelector('footer')?.innerText.includes(imageRights)
      && !document.querySelector('main')?.innerText.includes(imageRights)
      && !document.querySelector('main')?.innerText.toLowerCase().includes('commissie');
  };
  const guideFooter = () => {
    const f=document.querySelector('footer');
    return !!f && !/Advertentielinks:|commissie|Productgegevens komen van de aangesloten winkels/i.test(f.innerText)
      && !!f.querySelector('a[href="/contact-privacy.html"]')
      && !!f.querySelector('a[href="/auteursrecht.html"]');
  };
  await cdp.send('Page.navigate', {url:origin+'/accessoires.html'});
  await until(() => evaluate(cdp, () => !document.getElementById('accessoryQuery')?.disabled
    && !!document.querySelector('#accessoryCatalog .card a[href^="/?product="]')), 'Smartphonehoesjes catalogue');
  fits(await evaluate(cdp, layout, ['#accessoryQuery','#accessoryType','#accessorySort',
    '#accessoryCatalog .card h2','#accessoryCatalog .card a.primary','#accessoryCatalog .card a[href^="/?product="]']), width, 'Smartphonehoesjes catalogue');
  assert(await evaluate(cdp, footer), 'accessories footer unchanged without extra paragraph');
  await checkVideos(cdp,'accessoires',['accessoire'],mobile);
  const example=await evaluate(cdp, () => {
    const card=document.querySelector('#accessoryCatalog .card'),a=card.querySelector('a.primary'),d=card.querySelector('a[href^="/?product="]');
    const link=new URL(a.href),detail=new URL(d.href);
    return {name:card.querySelector('h2').innerText,id:detail.searchParams.get('product'),merchant:link.searchParams.get('m'),publisher:link.searchParams.get('a'),product:link.searchParams.get('p'),sponsored:a.rel.includes('sponsored'),route:detail.pathname+detail.search};
  });
  assert(example.name && example.id===example.product && example.merchant==='8261' && example.publisher==='3124230' && example.sponsored,'Smartphonehoesjes exact affiliate identity');
  await cdp.send('Page.navigate', {url:origin+example.route});
  await until(() => evaluate(cdp, () => document.querySelector('#modalTitle')?.innerText
    && !document.getElementById('detailModal').classList.contains('hidden')), 'Smartphonehoesjes exact product details');
  const exact=await evaluate(cdp, () => ({
    name:document.querySelector('#modalTitle').innerText,
    links:[...document.querySelectorAll('#detailModal .kh-detail-offers .shopBtn')].map(a=>a.href)
  }));
  assert.equal(exact.name,example.name,'Smartphonehoesjes product identity');
  assert(exact.links.some(h=>{const u=new URL(h);return u.searchParams.get('m')==='8261'&&u.searchParams.get('a')==='3124230'&&u.searchParams.get('p')===example.id;}),'Smartphonehoesjes detail link');
  fits(await evaluate(cdp,layout,['#modalTitle','#closeModal','#detailModal .kh-detail-offers']),width,'Smartphonehoesjes details');

  const guides={smartphones:'Smartphones',laptops:'Laptops',monitoren:'Monitoren',tablets:'Tablets',smartwatches:'Smartwatches',drones:'Drones',cameras:'Camera’s',televisies:'Televisies',audio:'Audio',keukenapparatuur:'Keukenapparatuur'};
  for(const [slug,category] of Object.entries(guides)){
    await cdp.send('Page.navigate',{url:origin+'/'+slug+'-vergelijken.html'});
    await until(()=>evaluate(cdp,()=>document.readyState==='complete'&&!!document.querySelector('main a.cta')),'guide '+slug);
    fits(await evaluate(cdp,layout,['main h1','main a.cta']),width,'guide '+slug);
    const target=await evaluate(cdp,()=>{const u=new URL(document.querySelector('main a.cta').href);return {page:u.searchParams.get('pagina'),category:u.searchParams.get('categorie'),same:u.origin===location.origin};});
    assert.deepEqual(target,{page:'producten',category,same:true},'guide route '+slug);
    assert(await evaluate(cdp,guideFooter),'compact guide footer '+slug);
    if(slug==='laptops'){
      await until(()=>evaluate(cdp,()=>{const image=document.querySelector('.kh-guide-visual figure > img');return image?.complete&&image.naturalWidth>0;}),'guide photo '+slug);
      fits(await evaluate(cdp,layout,['.kh-guide-visual figure > img','main h1','main a.cta']),width,'guide photo '+slug);
      const visuals=await evaluate(cdp,()=>[...document.querySelectorAll('.kh-guide-visual figure > img')].map(img=>({local:new URL(img.src).origin===location.origin,alt:!!img.alt})));
      assert.equal(visuals.length,1,'guide photo count '+slug);
      assert(visuals.every(v=>v.local&&v.alt),'guide photo locality and alt '+slug);
    }
    const approved={smartphones:['phone2'],laptops:['laptop'],monitoren:['monitor2','gaming-toetsenbord','gaming-pc'],tablets:['tablet'],smartwatches:['watch'],drones:['drone'],cameras:['camera'],televisies:[],audio:['headphones'],keukenapparatuur:['espresso','keuken-vaatwasser','keuken-koffie','witgoed']};
    await checkVideos(cdp,slug,approved[slug],mobile);

  }
  await cdp.send('Page.navigate',{url:origin+'/koptelefoon-kiezen.html'});
  await until(()=>evaluate(cdp,()=>document.readyState==='complete'&&!!document.querySelector('.cta a.button:not(.alt)')),'headphone buying guide');
  fits(await evaluate(cdp,layout,['main h1','.cta a.button:not(.alt)']),width,'headphone guide');
  assert(await evaluate(cdp,guideFooter),'compact headphone guide footer');
  await until(()=>evaluate(cdp,()=>{const image=document.querySelector('.kh-guide-visual figure > img');return image?.complete&&image.naturalWidth>0;}),'headphone photo');
  fits(await evaluate(cdp,layout,['.kh-guide-visual figure > img','main h1']),width,'headphone photo');
  const headphonePhoto=await evaluate(cdp,()=>{const r=document.querySelector('.kh-guide-visual figure > img').getBoundingClientRect();return {width:r.width,height:r.height}});
  assert(headphonePhoto.width<=(mobile?361:321)&&headphonePhoto.height<=(mobile?146:191),'headphone photo must remain compact');
  const headphoneTarget=await evaluate(cdp,()=>{const u=new URL(document.querySelector('.cta a.button:not(.alt)').href);return {category:u.searchParams.get('categorie'),page:u.searchParams.get('pagina'),route:u.pathname+u.search};});
  assert.equal(headphoneTarget.page,'producten');
  assert.equal(headphoneTarget.category,'Audio','headphone guide should open Audio');
  await cdp.send('Page.navigate',{url:origin+headphoneTarget.route});
  await until(()=>evaluate(cdp,()=>window.koopHelderSearchReady===true
    && document.querySelector('#activeCatalogFilters')?.innerText.includes('Audio')
    && !!document.querySelector('#grid .product')),'headphone to Audio catalogue');
  fits(await evaluate(cdp,layout,['#sectionTitle','#catalogSearch','#grid .product h3']),width,'Audio catalogue from guide');

  await cdp.send('Page.navigate',{url:origin+'/black-friday.html'});
  await until(()=>evaluate(cdp,()=>!!document.querySelector('#actieLijst .shop')
    && !document.querySelector('#actieStatus')?.innerText.includes('controleren…')),'live action page');
  fits(await evaluate(cdp,layout,['main h1','#actieStatus','#actieLijst .shop']),width,'action overview');
  assert(await evaluate(cdp,footer),'action page footer unchanged without extra paragraph');
  await checkVideos(cdp,'aanbiedingen',['aanbieding-laptop','keuze-notities'],mobile);
  const offers=await evaluate(cdp,()=>{
    return [...document.querySelectorAll('#actieLijst article.deal')].map(a=>{
      const l=a.querySelector('a.button'),u=l?new URL(l.href):null,rect=l?.getBoundingClientRect();
      return {title:a.querySelector('h3')?.innerText,state:a.querySelector('.state')?.innerText,
        code:!!a.querySelector('.code'),same:u?.origin===location.origin,route:u?.pathname+u?.search,usable:!!rect&&rect.height>=40&&rect.left>=-1&&rect.right<=innerWidth+1};
    });
  });
  assert(offers.every(a=>a.title&&a.same&&a.usable&&(!a.code||a.state==='Actief')),'action controls, internal destinations, hidden future codes');
  const storeCoverage=await evaluate(cdp,()=>{
    const shops=Object.values(window.KHOfferPolicy.shops);
    const headings=[...document.querySelectorAll('#actieLijst>.shop:not(.kh-no-current-offers)>h2')].map(e=>e.innerText);
    const links=[...document.querySelectorAll('#actieLijst .kh-other-shops a')].map(a=>{const r=a.getBoundingClientRect();return {name:a.innerText,href:a.getAttribute('href'),usable:r.height>=44&&r.width>0&&r.left>=-1&&r.right<=innerWidth+1}});
    return shops.map(s=>({name:s.name,covered:headings.includes(s.name)||links.some(a=>a.name===s.name&&a.href===s.href&&a.usable)}));
  });
  assert.equal(storeCoverage.length,12);
  assert(storeCoverage.every(s=>s.covered),'All registered stores must be visible with correct usable destination: '+JSON.stringify(storeCoverage));
  const overviewExpected=await evaluate(cdp,async()=>{
    const policy=window.KHOfferPolicy;
    return policy.selectBanners(await policy.loadData(),Date.now()).map(x=>x.title).sort();
  });
  assert.deepEqual(offers.filter(a=>['Actief','Wisselende sale'].includes(a.state)).map(a=>a.title).sort(),overviewExpected,'rendered central active offers match homepage policy');

  await cdp.send('Page.navigate',{url:origin+'/pastcheck-exact.html#printer'});
  await until(()=>evaluate(cdp,()=>document.readyState==='complete'&&!!document.querySelector('#printerSearch')),'printer guide');
  await until(()=>evaluate(cdp,()=>!document.querySelector('#phoneModel').disabled&&!document.querySelector('#tabletModel').disabled&&!document.querySelector('#printerModel').disabled),'exact model lists loaded');
  for(const prefix of ['phone','tablet','printer']){
    const confirmed=await evaluate(cdp,prefix=>{const select=document.getElementById(prefix+'Model'),input=document.getElementById(prefix+'Search'),button=document.getElementById(prefix+'Exact');const name=[...select.options].map(o=>o.value).find(v=>v&&v.length>2);input.value=name;input.dispatchEvent(new Event('input',{bubbles:true}));return {name,shown:!button.hidden,selected:select.value}},prefix);
    assert(confirmed.name&&confirmed.shown&&confirmed.selected==='','exact option shown only after full typed name: '+prefix);
    fits(await evaluate(cdp,layout,['#'+prefix+'Search','#'+prefix+'Model','#'+prefix+'Exact']),width,'exact model confirmation '+prefix);
    const chosen=await evaluate(cdp,prefix=>{document.getElementById(prefix+'Exact').click();return {value:document.getElementById(prefix+'Model').value,hidden:document.getElementById(prefix+'Exact').hidden}},prefix);
    assert.deepEqual(chosen,{value:confirmed.name,hidden:true},'explicit exact model confirmation '+prefix);
  }
  const calculator=await evaluate(cdp,()=>{const field=document.querySelector('#costForm [name="purchase"]'),input=document.querySelector('#printerSearch');field.value='321';input.value=input.value.toUpperCase();input.dispatchEvent(new Event('input',{bubbles:true}));return field.value});
  assert.equal(calculator,'321','typing without changing printer preserves calculator input');

  await checkVideos(cdp,'printers',['printer-toner','printer-papier'],mobile);
  for(const [route,names] of [['keuzehulp',['keuze-notities']],['pastcheck',['past-kabel','past-hub']]]) {
    await cdp.send('Page.navigate',{url:origin+'/?pagina='+route});
    await until(()=>evaluate(cdp,route=>!!document.querySelector('#sectionBody #'+route+' .kh-sfeer-toggle:not([disabled])'),route),'route clip '+route);
    const results=await evaluate(cdp,route=>[...document.querySelectorAll('#sectionBody #'+route+' video[data-kh-sfeer]')].map(v=>({name:new URL(v.querySelector('source').src).pathname.split('/').pop().replace('.mp4',''),width:v.getBoundingClientRect().width,muted:v.muted})),route);
    assert.deepEqual(results.map(v=>v.name),names,'visible section clips '+route);
    assert(results.every(v=>v.width>0&&v.width<=321&&v.muted),'compact section clips '+route);
    await evaluate(cdp,route=>document.querySelector('#sectionBody #'+route+' video').scrollIntoView({block:'center'}),route);
    await until(()=>evaluate(cdp,route=>{const v=document.querySelector('#sectionBody #'+route+' video');return v.videoWidth===640&&!v.paused&&!v.error;},route),'route clip playback '+route,20000);
    if(route==='keuzehulp'){
      await until(()=>evaluate(cdp,()=>document.querySelector('#guideType').options.length>12&&!document.querySelector('#guideTypeSearch').disabled&&!document.querySelector('#guideNeedSearch').disabled),'searchable choice lists');
      fits(await evaluate(cdp,layout,['#guideTypeSearch','#guideType','#guideNeedSearch','#guideNeed']),width,'choice search controls');
    const intro=await evaluate(cdp,()=>{const es=[...document.querySelectorAll('#keuzehulp .choiceIntro > *')],rs=es.map(e=>{const b=e.getBoundingClientRect();return {left:b.left,right:b.right,top:b.top,bottom:b.bottom,width:b.width}});return {boxes:rs,overflow:document.documentElement.scrollWidth>document.documentElement.clientWidth};});
    assert.equal(intro.boxes.length,3,'choice intro has distinct copy, clip and information');
    assert(!intro.overflow&&intro.boxes.every(x=>x.width>0),'choice intro fits');
    if(width>900)assert(intro.boxes.every((x,i)=>!i||x.left>=intro.boxes[i-1].right-1),'choice intro aligned side by side');

      const filter=await evaluate(cdp,()=>{const input=document.querySelector('#guideTypeSearch'),type=document.querySelector('#guideType'),before=type.options.length;input.value='televisie';input.dispatchEvent(new Event('input',{bubbles:true}));return {before,after:type.options.length,values:[...type.options].map(o=>o.value),valid:input.validity.valid,hint:document.querySelector('#guideTypeSearchHint').innerText}});
      assert(filter.after<filter.before&&filter.values.includes('Televisies')&&!filter.valid&&/gevonden/.test(filter.hint),'choice type search narrows options without silently applying');
      const selected=await evaluate(cdp,()=>{const type=document.querySelector('#guideType'),input=document.querySelector('#guideTypeSearch');type.value='Televisies';type.dispatchEvent(new Event('change',{bubbles:true}));return {type:type.value,search:input.value,valid:input.validity.valid}});
      assert.deepEqual(selected,{type:'Televisies',search:'',valid:true},'select exact category and reset search');
      const brands=await evaluate(cdp,()=>{const input=document.querySelector('#guideNeedSearch'),brand=document.querySelector('#guideNeed');if(input.disabled)return {small:true};input.value='sam';input.dispatchEvent(new Event('input',{bubbles:true}));const values=[...brand.options].map(o=>o.value);const samsung=values.find(v=>v.toLowerCase()==='samsung');if(samsung){brand.value=samsung;brand.dispatchEvent(new Event('change',{bubbles:true}));}return {small:false,values,selected:brand.value,search:input.value,valid:input.validity.valid}});
      if(!brands.small)assert(brands.values.some(v=>v.toLowerCase()==='samsung')&&brands.selected.toLowerCase()==='samsung'&&brands.search===''&&brands.valid,'brand search uses actual available brands');
      const reset=await evaluate(cdp,()=>{const source=document.querySelector('#guideCatalogSource');source.value='curated';source.dispatchEvent(new Event('change',{bubbles:true}));return ['guideType','guideNeed'].every(id=>document.querySelector('#'+id+'Search').disabled&&document.querySelector('#'+id+'SearchWrap').classList.contains('hidden'))});
      assert(reset,'curated choice mode retains original controls');
    }else{
      const controls=['#pastStep1','#pastStep2','#pastStep3','#pastType','#pastFields','#pastEvidence'];
      const layoutResult=await evaluate(cdp,layout,controls);
      fits(layoutResult,width,'PastCheck steps and inputs');
      assert(layoutResult.elements.slice(0,3).every(e=>e.height>=44),'PastCheck touch targets');
      assert(await evaluate(cdp,()=>{document.querySelector('#pastStep1').click();return document.activeElement.id==='pastType';}),'PastCheck step 1 focuses combination');
      const cases=[
        ['monitor',{output:'hdmi',input:'hdmi',cable:'yes',performance:'yes'},'De gekozen poorten bieden dezelfde videoroute'],
        ['monitor',{output:'data',input:'hdmi',cable:'yes',performance:'yes'},'Deze USB-C-poort levert geen direct videosignaal'],
        ['sound',{tv:'earc',bar:'arc',cable:'yes',format:'yes'},'Beide gekozen poorten ondersteunen ARC'],
        ['power',{device:'yes',charger:'yes',profiles:'yes',cable:'yes',required:'65',available:'100',cablewatts:'100'},'De wattages halen de ingevulde richtwaarde'],
        ['power',{device:'yes',charger:'yes',profiles:'yes',cable:'yes',required:'65',available:'45',cablewatts:'100'},'Het opgegeven vermogen blijft onder je richtwaarde']
      ];
      for(const [type,values,expected] of cases){
        const result=await evaluate(cdp,({type,values})=>{
          const el=id=>document.getElementById(id);
          el('pastType').value=type;el('pastType').dispatchEvent(new Event('change',{bubbles:true}));
          el('pastStep2').click();
          const focused=document.activeElement===el('pastFields').querySelector('select,input');
          for(const [key,value] of Object.entries(values)){el('past-'+key).value=value;el('past-'+key).dispatchEvent(new Event('input',{bubbles:true}));}
          el('pastEvidence').value='yes';
          el('pastStep3').click();
          return {focused,visible:!el('pastResults').classList.contains('hidden'),title:el('pastResultTitle').textContent};
        },{type,values});
        assert(result.focused&&result.visible&&result.title===expected,'PastCheck step 2/3 '+type+' '+JSON.stringify(result));
        fits(await evaluate(cdp,layout,['#pastResults','#pastVerdict']),width,'PastCheck result '+type);
      }
      const invalid=await evaluate(cdp,()=>{const f=document.querySelector('#past-required');f.value='241';f.dispatchEvent(new Event('input',{bubbles:true}));document.querySelector('#pastStep3').click();return !f.validity.valid&&document.querySelector('#pastResults').classList.contains('hidden');});
      assert(invalid,'invalid wattage must not produce a stale result');
      const reset=await evaluate(cdp,()=>{
        const el=id=>document.getElementById(id);
        el('pastModelA').value='Testmodel A';el('pastModelB').value='Testmodel B';
        el('pastModelA').closest('details').open=true;
        el('pastForm').querySelector('button[type=reset]').click();
        return {type:el('pastType').value,fields:[...el('pastFields').querySelectorAll('select,input')].map(e=>[e.id,e.value]),evidence:el('pastEvidence').value,names:[el('pastModelA').value,el('pastModelB').value],hidden:el('pastResults').classList.contains('hidden'),focus:document.activeElement.id};
      });
      assert.deepEqual(reset,{type:'monitor',fields:[['past-output','unknown'],['past-input','unknown'],['past-cable','unknown'],['past-performance','unknown']],evidence:'unknown',names:['',''],hidden:true,focus:'pastType'},'PastCheck reset restores the matching questions and clears answers');
      const unknown=await evaluate(cdp,()=>{document.querySelector('#pastStep3').click();return document.querySelector('#pastResultTitle').textContent;});
      assert.equal(unknown,'Er ontbreken gegevens voor een betrouwbare conclusie','PastCheck unknown data');
      console.log('PastCheck steps, outcomes, invalid values and reset verified at '+width+'px');
    }

  }
  for(const [path,heading,detail] of [['/contact-privacy.html','Contact en informatie','#privacy'],['/auteursrecht.html','Auteursrecht en gebruiksrechten','main .kh-image-rights']]) {
    await cdp.send('Page.navigate',{url:origin+'/laptops-vergelijken.html'});
    await until(()=>evaluate(cdp,path=>!!document.querySelector('footer a[href="'+path+'"]'),path),'guide footer link '+path);
    await evaluate(cdp,path=>document.querySelector('footer a[href="'+path+'"]').click(),path);
    await until(()=>evaluate(cdp,({path,heading,detail})=>location.pathname===path&&document.querySelector('main h1')?.innerText.includes(heading)&&document.querySelector(detail)?.getBoundingClientRect().height>0,{path,heading,detail}),'direct legal content '+path);
    fits(await evaluate(cdp,layout,['main h1',detail]),width,'direct legal page '+path);
  }
  await cdp.send('Page.navigate',{url:origin+'/?pagina=contact#privacyNotice'});
  await until(()=>evaluate(cdp,()=>document.querySelector('#sectionBody #privacyNotice')?.open&&!!document.querySelector('#clearSavedData')),'direct privacy settings');
  await cdp.send('Page.navigate',{url:origin+'/?pagina=contact#copyrightNotice'});
  await until(()=>evaluate(cdp,()=>document.querySelector('#sectionBody #copyrightNotice')?.open&&document.querySelector('#copyrightNotice .kh-image-rights')?.getBoundingClientRect().height>0),'image legal notice direct route');
  fits(await evaluate(cdp,layout,['#copyrightNotice summary','#copyrightNotice .kh-image-rights']),width,'image rights notice');
  assert(await evaluate(cdp,()=>document.querySelectorAll('#copyrightNotice .kh-image-rights').length===1&&!document.querySelector('footer .kh-image-rights')),'image legal text only in copyright section');
  assert(await evaluate(cdp,()=>!document.querySelector('footer').innerText.includes('Advertentielinks:')&&document.querySelector('footer a[href="/?pagina=contact#copyrightNotice"]')?.textContent==='Auteursrecht en gebruiksrechten'),'homepage footer without extra paragraph and existing rights link');
  await evaluate(cdp,()=>{document.querySelector('#copyrightNotice summary').click();document.querySelector('footer a[href="/?pagina=contact#copyrightNotice"]').click();});
  assert(await evaluate(cdp,()=>document.querySelector('#copyrightNotice')?.open&&location.hash==='#copyrightNotice'),'footer link opens copyright section');
  console.log(JSON.stringify({mode:live?'live':'local',width,height,accessory:exact.name,guides:Object.keys(guides).length+1,headphoneTarget:'Audio',offerCards:offers.length,footer:'ok',overflow:false}));
}

// Guard against the exact visual defects reported from Henri's phone:
 // a wrapped inline border and mismatched horizontal guides on cards.
async function checkGuideAlignment(cdp,origin,width,height) {
  const mobile=width<=700;
  await cdp.send('Page.navigate',{url:'about:blank'});
  await cdp.send('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile,screenWidth:width,screenHeight:height});
  await cdp.send('Emulation.setTouchEmulationEnabled',{enabled:mobile});
  for(const slug of ['smartphones','laptops','televisies','audio','keukenapparatuur','cameras','koptelefoon','drones','monitoren','tablets','smartwatches','accessoires']){
    const path='/'+slug+(slug==='accessoires'?'.html':slug==='koptelefoon'?'-kiezen.html':'-vergelijken.html');
    await cdp.send('Page.navigate',{url:origin+path});
    await until(()=>evaluate(cdp,(path)=>location.pathname===path&&document.readyState==='complete'&&!!document.querySelector('.kh-guide-visual figure > img,.kh-guide-visual figure > .kh-sfeer-toggle video'),path),'alignment '+slug+' '+width);
    const boxes=await evaluate(cdp,()=>{
      const f=document.querySelector('.kh-guide-visual'),img=f.querySelector('figure > img,figure > .kh-sfeer-toggle video'),cta=f.querySelector('a.cta');
      const rect=e=>{const r=e.getBoundingClientRect();return {left:r.left,right:r.right,top:r.top,bottom:r.bottom,width:r.width,height:r.height}};
      const box=rect(f),photo=rect(img),button=cta&&rect(cta);
      const images=[...document.querySelectorAll('.kh-guide-visual figure > img,.kh-guide-visual figure > .kh-sfeer-toggle video')].map(rect);
      return {box,photo,button,images,buttonFragments:cta?.getClientRects().length,viewport:document.documentElement.clientWidth,scrollWidth:document.documentElement.scrollWidth};
    });
    assert(boxes.scrollWidth<=boxes.viewport+1,'guide page overflow '+slug+' '+width);
    const categories=await evaluate(cdp,()=>[...document.querySelectorAll('.kh-guide-categories li > a,.kh-guide-categories li > span')].map(e=>({route:e.getAttribute('href')||e.dataset.route,height:e.getBoundingClientRect().height,visible:e.getBoundingClientRect().width>0})));
    assert.deepEqual(categories.map(e=>e.route),['/smartphones-vergelijken.html','/laptops-vergelijken.html','/televisies-vergelijken.html','/audio-vergelijken.html','/cameras-vergelijken.html','/drones-vergelijken.html','/tablets-vergelijken.html','/smartwatches-vergelijken.html','/monitoren-vergelijken.html','/keukenapparatuur-vergelijken.html','/accessoires.html','/pastcheck-exact.html#printer','/monitoren-vergelijken.html#gaming'],'all guide category links '+slug+' '+width);
    assert(categories.every(e=>e.visible&&e.height>=44),'guide category hit targets '+slug+' '+width);
    if(!['accessoires','koptelefoon'].includes(slug)){
      const alignment=await evaluate(cdp,()=>{const hero=document.querySelector('.kh-guide-visual').getBoundingClientRect(),grid=document.querySelector('main > .grid').getBoundingClientRect();return {left:Math.abs(hero.left-grid.left),right:Math.abs(hero.right-grid.right),inline:document.querySelectorAll('main > .grid .kh-inline-sfeer').length}});
      assert(alignment.left<=1&&alignment.right<=1&&alignment.inline===0,'aligned guide layout with no media stretching text cards '+slug+' '+width+' '+JSON.stringify(alignment));
    }
    assert(boxes.images.every(i=>i.width>0&&i.height>0&&i.width<=(mobile?361:321)&&i.height<=(mobile?146:191)),'compact images '+slug+' '+width+' '+JSON.stringify(boxes));
    assert(Math.abs((boxes.photo.left+boxes.photo.right)/2-(boxes.box.left+boxes.box.right)/2)<=1 || !mobile,'photo centered '+slug+' '+width);
    if(boxes.button){
      assert(boxes.buttonFragments===1&&boxes.button.height>=44,'single usable CTA '+slug+' '+width);
      if(mobile){
        assert(Math.abs(boxes.photo.left-boxes.button.left)<=1&&Math.abs(boxes.photo.right-boxes.button.right)<=1,'photo and CTA edges must align '+slug+' '+width+' '+JSON.stringify(boxes));
        assert(boxes.photo.top-boxes.button.bottom>=8,'photo and CTA need breathing room '+slug+' '+width);
      }else{
        assert(boxes.photo.left>=boxes.button.right-1,'desktop columns must not overlap '+slug+' '+width);
      }
    }
  }
  await cdp.send('Page.navigate',{url:origin+'/'});
  await until(()=>evaluate(cdp,()=>document.querySelector('.kh-start-card[href="/?pagina=koopgids"]')?.getBoundingClientRect().height>0),'Koopgids start card '+width);
  const shops=await evaluate(cdp,()=>{
    const grid=document.querySelector('#winkeloverzicht .shopBrowse');
    return {columns:getComputedStyle(grid).gridTemplateColumns.split(' ').length,viewport:document.documentElement.clientWidth,scrollWidth:document.documentElement.scrollWidth,
      cards:[...grid.querySelectorAll('.shopBrowseCard')].map(card=>{
        const box=card.getBoundingClientRect(),logo=card.firstElementChild.getBoundingClientRect(),cta=card.querySelector('.shopBrowseAction'),btn=cta.getBoundingClientRect(),r=document.createRange();r.selectNodeContents(cta);
        const fragments=[...r.getClientRects()].filter(t=>t.width>0&&t.height>0);
        return {href:card.getAttribute('href'),top:box.top,height:box.height,left:box.left,right:box.right,width:box.width,logoHeight:logo.height,buttonHeight:btn.height,
          contentInside:fragments.every(t=>t.left>=btn.left-1&&t.right<=btn.right+1&&t.top>=btn.top-1&&t.bottom<=btn.bottom+1)};
      })};
  });
  assert.equal(shops.cards.length,12,'twelve shop cards retained '+width);
  assert.equal(new Set(shops.cards.map(c=>c.href)).size,12,'distinct shop destinations '+width);
  assert.equal(shops.columns,width<=760?2:width>=1200?4:3,'responsive merchant grid '+width);
  assert(shops.scrollWidth<=shops.viewport+1&&shops.cards.every(c=>c.left>=-1&&c.right<=shops.viewport+1&&c.buttonHeight>=44&&c.contentInside),'merchant cards and button text fit '+width+' '+JSON.stringify(shops));
  if(width<=760){
    assert(shops.cards.every(c=>c.height<=225&&c.logoHeight<=55),'compact mobile merchant cards '+width+' '+JSON.stringify(shops));
    for(let i=0;i<shops.cards.length;i+=2)assert(Math.abs(shops.cards[i].top-shops.cards[i+1].top)<=1&&Math.abs(shops.cards[i].height-shops.cards[i+1].height)<=1,'aligned mobile merchant pair '+width);
  }

  await evaluate(cdp,()=>document.querySelector('.kh-start-card[href="/?pagina=koopgids"]').click());
  await until(()=>evaluate(cdp,()=>document.querySelector('#sectionBody #koopgids > p > a.secondary')?.getBoundingClientRect().height>0),'Koopgids link '+width);
  const label=await evaluate(cdp,()=>{
    const a=document.querySelector('#sectionBody #koopgids > p > a.secondary'),b=a.getBoundingClientRect(),r=document.createRange();
    r.selectNodeContents(a);
    const text=[...r.getClientRects()].filter(t=>t.width>0&&t.height>0);
    return {fragmentCount:a.getClientRects().length,width:b.width,height:b.height,allInside:text.every(t=>t.left>=b.left-1&&t.right<=b.right+1&&t.top>=b.top-1&&t.bottom<=b.bottom+1),lineCount:new Set(text.map(t=>Math.round(t.top))).size,href:new URL(a.href).pathname,scrollWidth:document.documentElement.scrollWidth,viewport:document.documentElement.clientWidth};
  });
  assert(label.fragmentCount===1&&label.height>=44&&label.allInside,'Koopgids continuous single border '+width+' '+JSON.stringify(label));
  assert(label.scrollWidth<=label.viewport+1&&label.href==='/koptelefoon-kiezen.html','Koopgids route and no overflow '+width);
  if(width<=390)assert(label.lineCount>=2,'narrow phone must exercise multi-line Koopgids label '+width);
  const routes=await evaluate(cdp,()=>[...document.querySelectorAll('#sectionBody #koopgids .helpgrid:not(.kh-general-grid) .kh-guide-card > a.kh-guide-link')].map(a=>{const b=a.getBoundingClientRect(),p=a.parentElement.getBoundingClientRect();return {href:new URL(a.href).pathname+new URL(a.href).hash,width:b.width,height:b.height,style:[getComputedStyle(a).padding,getComputedStyle(a.querySelector('h3')).fontSize,getComputedStyle(a.querySelector('p')).fontSize,getComputedStyle(a.querySelector('.kh-guide-more')).fontSize].join('|'),fullCard:b.width>=p.width-3&&b.height>=p.height-3};}));
  assert.deepEqual(routes.map(r=>r.href),['/smartphones-vergelijken.html','/laptops-vergelijken.html','/televisies-vergelijken.html','/audio-vergelijken.html','/cameras-vergelijken.html','/drones-vergelijken.html','/tablets-vergelijken.html','/smartwatches-vergelijken.html','/monitoren-vergelijken.html','/keukenapparatuur-vergelijken.html','/accessoires.html','/pastcheck-exact.html#printer','/monitoren-vergelijken.html#gaming'],'all thirteen guide destinations '+width);
  assert(routes.every(r=>r.width>0&&r.height>=44&&r.fullCard),'whole cards are usable links '+width);
  assert(routes.every(r=>r.style===routes[0].style),'all thirteen guide cards share typography and padding '+width);
  assert(routes.slice(-2).every(r=>Math.abs(r.width-routes[0].width)<=2&&r.height>=Math.min(...routes.slice(0,11).map(x=>x.height))-2),'new cards use full guide-card dimensions '+width);
  const tips=await evaluate(cdp,()=>[...document.querySelectorAll('#sectionBody #koopgids .kh-general-grid .kh-guide-card > a.kh-guide-link')].map(a=>{const b=a.getBoundingClientRect(),p=a.parentElement.getBoundingClientRect();return {href:new URL(a.href).pathname+new URL(a.href).search,width:b.width,height:b.height,style:[getComputedStyle(a).padding,getComputedStyle(a.querySelector('h3')).fontSize,getComputedStyle(a.querySelector('p')).fontSize,getComputedStyle(a.querySelector('.kh-guide-more')).fontSize].join('|'),fullCard:b.width>=p.width-3&&b.height>=p.height-3};}));
  assert.deepEqual(tips.map(r=>r.href),['/?pagina=keuzehulp','/?pagina=producten'],'general tips direct destinations '+width);
  assert(tips.every(r=>r.fullCard&&r.style===routes[0].style&&Math.abs(r.width-routes[0].width)<=2),'general tips same full-card styling '+width);
  assert(Math.abs(tips[0].height-tips[1].height)<=2,'general tips exactly equal height '+width);
  if(width>900){
    const cards=await evaluate(cdp,()=>[...document.querySelectorAll('#sectionBody #koopgids .kh-guide-card')].map(e=>Math.round(e.getBoundingClientRect().top)));
    const rows=[...new Set(cards)].map(y=>cards.filter(t=>t===y).length);
    assert.deepEqual(rows,[3,3,3,3,3],'five balanced rows of guides and general tips');
  }

  if(width===390||width===1366){
    for(const [href,id] of [['/?pagina=keuzehulp','keuzehulp'],['/?pagina=producten','producten']]){
      await evaluate(cdp,href=>document.querySelector('#sectionBody #koopgids .kh-general-grid a[href="'+href+'"]').click(),href);
      await until(()=>evaluate(cdp,({href,id})=>location.pathname+location.search===href&&!!document.querySelector('#sectionBody #'+id),{href,id}),'general tip opens '+id);
      await cdp.send('Page.navigate',{url:origin+'/?pagina=koopgids'});
      await until(()=>evaluate(cdp,()=>!!document.querySelector('#sectionBody #koopgids .kh-general-grid a')),'return to general tips');
    }
    for(const [href,anchor] of [['/pastcheck-exact.html#printer','#printer'],['/monitoren-vergelijken.html#gaming','#gaming']]){
      await evaluate(cdp,href=>document.querySelector('#sectionBody #koopgids a.kh-guide-link[href="'+href+'"]').click(),href);
      await until(()=>evaluate(cdp,({href,anchor})=>location.pathname+location.hash===href&&!!document.querySelector(anchor),{href,anchor}),'guide card directly opens '+href);
      await cdp.send('Page.navigate',{url:origin+'/?pagina=koopgids'});
      await until(()=>evaluate(cdp,()=>!!document.querySelector('#sectionBody #koopgids .kh-guide-card')),'return to guide cards');
    }
  }

  await evaluate(cdp,()=>document.querySelector('#sectionBody #koopgids a.kh-guide-link[href="/audio-vergelijken.html"]').click());
  await until(()=>evaluate(cdp,()=>location.pathname==='/audio-vergelijken.html'&&!!document.querySelector('video[data-kh-sfeer] source[src="/assets/sfeervideos/headphones.mp4"]')),'start → Koopgids → video guide '+width);
  await cdp.send('Page.navigate',{url:origin+'/koptelefoon-kiezen.html'});
  await until(()=>evaluate(cdp,()=>location.pathname==='/koptelefoon-kiezen.html'&&!!document.querySelector('main h1')),'Koopgids destination '+width);
  console.log('Guide image/CTA alignments and Koopgids border passed: '+(live?'live':'local')+' '+width+'px');
}

// Actual browser captures for review, not a substitute for functional tests.
async function captureAudit(cdp,origin,width,height){
  const mobile=width<700;
  const dir=path.resolve(process.env.KH_SCREENSHOTS||'qa-screenshots',String(width));
  await fs.mkdir(dir,{recursive:true});
  await cdp.send('Page.navigate',{url:'about:blank'});
  await cdp.send('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile,screenWidth:width,screenHeight:height});
  await cdp.send('Emulation.setTouchEmulationEnabled',{enabled:mobile});
  const pages=[
    ['home','/'],...['producten','keuzehulp','pastcheck','accessoires','koopgids','werkwijze','over','contact','favorieten'].map(x=>['route-'+x,'/?pagina='+x]),
    ...['accessoires','acer','audio-vergelijken','audioshop','auteursrecht','bax','black-friday','cameras-vergelijken','contact-privacy','coolblue','drones-vergelijken','ep','expert','hobo','index-1','keukenapparatuur-vergelijken','koptelefoon-kiezen','laptops-vergelijken','lg','monitoren-vergelijken','panasonic-sd-r2530kxe','pastcheck-exact','reels','smartphones-vergelijken','smartwatches-vergelijken','tablets-vergelijken','televisies-vergelijken','yorcom'].map(x=>[x,'/'+x+'.html'])
  ];
  const metrics=[];
  async function capture(name,selector=null){
    if(selector)await evaluate(cdp,sel=>document.querySelector(sel)?.scrollIntoView({block:'start',behavior:'instant'}),selector);
    else await evaluate(cdp,()=>window.scrollTo(0,0));
    await delay(350);
    const shot=await cdp.send('Page.captureScreenshot',{format:'png',captureBeyondViewport:false});
    await fs.writeFile(path.join(dir,name+'.png'),Buffer.from(shot.data,'base64'));
  }
  for(const [name,route] of pages){
    const target=origin+route;
    await cdp.send('Page.navigate',{url:target});
    await until(()=>evaluate(cdp,url=>location.href===url&&document.readyState==='complete',target),'audit page '+route,20000);
    if(route.includes('?pagina='))await until(()=>evaluate(cdp,()=>!!document.querySelector('#sectionBody > *')&&document.body.classList.contains('sectionPageOpen')),'audit section '+route,20000);
    if(name==='pastcheck-exact')await until(()=>evaluate(cdp,()=>!document.querySelector('#phoneModel').disabled&&!document.querySelector('#tabletModel').disabled&&!document.querySelector('#printerModel').disabled),'audit exact models',60000);
    if(name==='route-producten')await until(()=>evaluate(cdp,()=>window.koopHelderSearchReady===true),'audit products',60000);
    await capture(name);
    if(!name.startsWith('route-')&&name!=='home'){
      const menu=await evaluate(cdp,()=>{
        const header=document.querySelector('.kh-site-header'), desktop=header?.querySelector('.kh-site-desktop-nav'), details=header?.querySelector('.kh-site-mobile-menu');
        if(!header||!desktop||!details)return null;
        const summary=details.querySelector('summary'),nav=details.querySelector('nav');
        const hrefs=n=>[...n.querySelectorAll('a')].map(a=>a.getAttribute('href'));
        const box=header.getBoundingClientRect(),show=n=>n.getBoundingClientRect().height>0;
        const initial={height:box.height,desktop:show(desktop),mobile:show(summary),nav:show(nav),hrefs:hrefs(desktop),mobileHrefs:hrefs(nav)};
        if(initial.mobile){summary.click();initial.open=details.open&&show(nav);initial.touch=[...nav.querySelectorAll('a')].every(a=>a.getBoundingClientRect().height>=44);summary.click();initial.closed=!details.open&&!show(nav);}
        return initial;
      });
      const links=['producten','keuzehulp','pastcheck','accessoires','koopgids','werkwijze','favorieten'].map(x=>'/?pagina='+x);
      assert(menu&&menu.height<=(mobile?86:96),'consistent standalone header height '+name+' '+JSON.stringify(menu));
      assert.deepEqual(menu.hrefs,links,'desktop header destinations '+name);
      assert.deepEqual(menu.mobileHrefs,links,'mobile header destinations '+name);
      assert(mobile?(!menu.desktop&&menu.mobile&&!menu.nav&&menu.open&&menu.touch&&menu.closed):(menu.desktop&&!menu.mobile&&!menu.nav),'visible header navigation and mobile toggle '+name+' '+JSON.stringify(menu));
      if(name==='pastcheck-exact'&&mobile){await evaluate(cdp,()=>document.querySelector('.kh-site-mobile-menu summary').click());await capture(name+'-menu');await evaluate(cdp,()=>document.querySelector('.kh-site-mobile-menu summary').click());}
    }
    const m=await evaluate(cdp,()=>({title:document.title,viewport:document.documentElement.clientWidth,scrollWidth:document.documentElement.scrollWidth,height:document.documentElement.scrollHeight,heading:document.querySelector('h1')?.innerText||'',buttons:[...document.querySelectorAll('button,a')].filter(e=>e.getBoundingClientRect().width>0&&e.getBoundingClientRect().height>0).length}));
    metrics.push({name,route,...m});
    if(name==='route-pastcheck'){
      await capture(name+'-fields','#pastFields');
      await evaluate(cdp,()=>document.getElementById('pastStep3').click());
      await capture(name+'-result','#pastResults');
    }
    if(name==='pastcheck-exact')for(const section of ['telefoon','tablet','printer'])await capture(name+'-'+section,'#'+section);
    if(await evaluate(cdp,()=>!!document.querySelector('footer')))await capture(name+'-footer','footer');
  }
  await fs.writeFile(path.join(dir,'metrics.json'),JSON.stringify(metrics,null,2));
  // Exercise actual destinations via the shared navigation, not just href attributes.
  for(const route of ['producten','keuzehulp','pastcheck','accessoires','koopgids','werkwijze','favorieten']){
    await cdp.send('Page.navigate',{url:origin+'/laptops-vergelijken.html'});
    await until(()=>evaluate(cdp,()=>location.pathname==='/laptops-vergelijken.html'&&document.readyState==='complete'),'header route source');
    await evaluate(cdp,({route,mobile})=>{
      const h=document.querySelector('.kh-site-header');
      if(mobile)h.querySelector('summary').click();
      h.querySelector((mobile?'.kh-site-mobile-menu':'.kh-site-desktop-nav')+' a[href="/?pagina='+route+'"]').click();
    },{route,mobile});
    await until(()=>evaluate(cdp,route=>new URL(location.href).searchParams.get('pagina')===route&&!!document.querySelector('#sectionBody > *')&&document.body.classList.contains('sectionPageOpen'),route),'shared header actual destination '+route);
  }
  console.log('Visual audit captured '+pages.length+' public routes at '+width+'px; shared header navigation tested');
}
async function main() {
  const profile = await fs.mkdtemp(path.join(os.tmpdir(), 'kh-chrome-'));
  let server, chrome, cdp;
  try {
    let origin = liveOrigin;
    if (!live) {
      server = serve();
      await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
      origin = 'http://127.0.0.1:' + server.address().port;
    }
    chrome = spawn(process.env.KH_CHROME || 'google-chrome', ['--headless=new',
      '--autoplay-policy=no-user-gesture-required', '--remote-debugging-port=0', '--remote-debugging-address=127.0.0.1',
      '--no-first-run', '--disable-background-networking', '--disable-dev-shm-usage',
      '--user-data-dir=' + profile, 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] });
    let launchError, stderr = '';
    chrome.on('error', error => { launchError = error; });
    chrome.stderr.on('data', data => { stderr = (stderr + data.toString()).slice(-4000); });
    const port = await until(async () => {
      if (launchError || chrome.exitCode !== null) throw new Error('Chrome failed to launch: ' + (launchError || stderr));
      try { return (await fs.readFile(path.join(profile, 'DevToolsActivePort'), 'utf8')).split('\n')[0]; }
      catch { return null; }
    }, 'Chrome start', 20000);
    const target = await (await fetch('http://127.0.0.1:' + port + '/json/new?about:blank', { method: 'PUT' })).json();
    cdp = await connect(target.webSocketDebuggerUrl);
    await cdp.send('Page.enable');
    await cdp.send('Network.enable');
    await cdp.send('Network.setBlockedURLs', { urls: live
      ? ['*cloudflareinsights.com*', '*koophelder-zoekmeting*'] : ['https://*'] });
    if(visualAudit){for(const [width,height] of [[390,844],[1366,900]]) await captureAudit(cdp,origin,width,height);return;}
    for (const [width, height] of [[390, 844], [1366, 900]]) {
      if (!gapsOnly) await check(cdp, origin, width, height);
      await checkCoverageGaps(cdp, origin, width, height);
      await checkAudioshop(cdp,origin,width,height);
    }
    for(const [width,height] of [[320,740],[360,800],[390,844],[430,932],[700,900],[1366,900]]) await checkGuideAlignment(cdp,origin,width,height);
    console.log('Real Chrome viewport checks passed (simulated smartphone and desktop).');
  } finally {
    cdp?.close();
    if (chrome && chrome.exitCode === null) {
      chrome.kill();
      await Promise.race([new Promise(resolve => chrome.once('exit', resolve)), delay(3000)]);
    }
    server?.close();
    // Chrome subprocesses can finish writing after the parent exits. Retry
    // transient ENOTEMPTY/EBUSY cleanup errors instead of failing a passed check.
    await fs.rm(profile, { recursive: true, force: true, maxRetries: 6, retryDelay: 200 });
  }
}

main().catch(error => { console.error(error); process.exitCode = 1; });
