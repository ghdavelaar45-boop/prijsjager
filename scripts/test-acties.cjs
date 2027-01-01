'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs');
const policy=require('../assets/acties.js');
const renderer=require('../assets/black-friday-acties.js');
const data=JSON.parse(fs.readFileSync('data/acties.json','utf8'));
assert.equal(data.schema,1);
assert(Array.isArray(data.promotions));
assert.strictEqual(policy,renderer,'Home and the overview must share exactly one eligibility policy.');
assert.equal(Object.keys(policy.shops).length,12);
for(const p of data.promotions){
 assert(renderer.valid(p),p.id);
 const start=Date.parse(p.startAt),end=Date.parse(p.endAt);
 const sample=p.productId?Date.parse(p.checkedAt):start;
 const shown=(offer,now)=>renderer.selectOffers({schema:1,promotions:[offer]},now).active.some(x=>x.id===offer.id);
 assert(!shown(p,start-1));
 assert(shown(p,sample));
 if(p.productId){
  assert(!shown(p,sample-1));assert(!shown(p,sample+48*3600000));
  assert.equal(renderer.actionHref(p),'/?product='+p.productId);assert(!renderer.valid({...p,productId:'bad'}));
 }else{assert(shown(p,end-1));}
 assert(!shown(p,end));
 assert(!renderer.valid({...p,approved:false}));
 assert(!renderer.valid({...p,shop:'unknown'}));
 assert(!renderer.valid({...p,endAt:'tomorrow'}));
 assert.equal(renderer.selectBanners({schema:1,promotions:[p]},sample,p.shop).length,1,p.id);
 if(p.shop==='expert'){
  assert.equal(p.source,'tradetracker');assert.equal(p.code,undefined);
  assert(!shown({...p,source:'awin'},sample));assert(!shown({...p,code:'WRONG'},sample));
 }
}
for(const page of ['index.html','acer.html','accessoires.html','coolblue.html','hobo.html','yorcom.html','lg.html','ep.html','expert.html','bax.html','audioshop.html']){
 const html=fs.readFileSync(page,'utf8');
 const central=html.indexOf('/assets/black-friday-acties.js"'),banner=html.indexOf('/assets/acties.js"');
 assert(central>=0&&banner>central,page+' must load the same reviewed policy before banners');
}
const coolblueCampaign = data.promotions.find(p => p.id === 'coolblue-black-friday-2026');
assert(coolblueCampaign, 'Expected the announced Coolblue Black Friday campaign');
assert.equal(coolblueCampaign.shop, 'coolblue');
assert.equal(coolblueCampaign.source, 'awin');
assert.equal(coolblueCampaign.startAt, '2026-11-09T00:00:00+01:00');
assert.equal(coolblueCampaign.endAt, '2026-12-01T00:00:00+01:00');
const blackFridayPage=fs.readFileSync('assets/black-friday-acties.js','utf8');
assert(blackFridayPage.includes("fetch('/data/acties.json'"),'Black Friday page should use the same approved action feed');
assert(!blackFridayPage.includes("fetch('/data/black-friday-acties.json'"),'Legacy action feed must not power live pages');
for(const shop of ['dutchplaza','mobielnl'])assert(blackFridayPage.includes(shop+':{name:'),'Black Friday page must list '+shop);
for(const code of ['BF3','SAVE10','GPU10'])assert(data.promotions.some(p=>p.code===code),'Expected already-announced Acer promotion '+code);
const winter = data.promotions.find(p => p.id === 'acer-winter-sale-2027');
assert(winter && winter.startAt === '2027-01-05T09:00:00+01:00' && winter.endAt === '2027-03-05T11:00:00+01:00');
assert(!policy.selectBanners({schema:1,promotions:[winter]},Date.parse(winter.startAt)-1).length);
assert(policy.selectBanners({schema:1,promotions:[winter]},Date.parse(winter.startAt)).length===1);
assert(!policy.selectBanners({schema:1,promotions:[winter]},Date.parse(winter.endAt)).length);
const promoScript=fs.readFileSync('assets/acties.js','utf8');
assert(promoScript.includes("heading.textContent='Actuele winkelacties'"));
assert(!promoScript.includes('Actuele Black Friday-acties'));
console.log('Promotion tests passed: central and legacy shop policies, source checks, exact start and expiry, safe fallback.');

assert.equal(Object.keys(renderer.shops).length,12);
const now=Date.parse('2026-12-28T12:00:00+01:00');
assert(data.publicOffers.length>=7);
for(const offer of data.publicOffers){
 assert(renderer.validPublic(offer),offer.id);
 assert(renderer.selectOffers(data,Date.parse(offer.checkedAt)).active.some(x=>x.id===offer.id));
 assert(!renderer.selectOffers(data,Date.parse(offer.endAt)).active.some(x=>x.id===offer.id));
 assert(!renderer.validPublic({...offer,code:'WRONG'}));
 assert(!renderer.validPublic({...offer,sourceUrl:'https://fake.example/'}));
 assert(!renderer.validPublic({...offer,shop:'expert'}));
 assert(renderer.shops[offer.shop].href.startsWith('/'));
 if(offer.productId){assert.equal(renderer.actionHref(offer),'/?product='+offer.productId);assert(!renderer.validPublic({...offer,productId:'bad'}));assert(!renderer.selectOffers(data,Date.parse(offer.checkedAt)+48*3600000).active.some(x=>x.id===offer.id));}
}
assert(renderer.selectOffers({...data,publicOffers:[]},now).active.length>=2);
// Reproduce the observed 1 January discrepancy independently of the current date.
const incident=Date.parse('2027-01-01T18:00:00+01:00');
const incidentFixture={schema:1,promotions:[
 {id:'incident-acer',shop:'acer',source:'awin',approved:true,title:'Confirmed Acer promotion',detail:'Regression fixture only.',startAt:'2027-01-01T15:00:00+01:00',endAt:'2027-01-05T09:00:00+01:00'}
],publicOffers:['lg','ep','mobielnl','bax'].map(shop=>({id:'incident-'+shop,shop,source:'merchant',reviewed:true,title:'Confirmed merchant campaign',detail:'Regression fixture only.',checkedAt:'2026-12-29T18:25:00+01:00',endAt:'2027-01-04T00:00:00+01:00',sourceUrl:'https://'+renderer.shops[shop].host+'/acties/'}))};
const incidentShops=new Set(renderer.selectBanners(incidentFixture,incident).map(x=>x.shop));
for(const shop of ['acer','lg','ep','mobielnl','bax'])assert(incidentShops.has(shop),'Missing from homepage: '+shop);
for(const time of [now,incident,Date.parse('2027-01-05T09:00:00+01:00')]){
 const reference=[...renderer.selectOffers(data,time).active,...renderer.selectSales(data,time)];
 assert.deepEqual(policy.selectBanners(data,time),reference,'Homepage and action overview differ');
 for(const shop of Object.keys(policy.shops))assert.deepEqual(policy.selectBanners(data,time,shop),reference.filter(x=>x.shop===shop));
}
const fixture={schema:1,promotions:Object.keys(policy.shops).map(shop=>({id:'test-'+shop,shop,source:shop==='expert'?'tradetracker':'awin',approved:true,title:'Confirmed action '+shop,detail:'Verified fixture only.',startAt:'2027-01-01T00:00:00+01:00',endAt:'2027-01-02T00:00:00+01:00'}))};
assert.equal(policy.selectBanners(fixture,incident).length,12,'Every registered shop must be eligible');
assert.equal(policy.selectBanners(fixture,Date.parse('2027-01-02T00:00:00+01:00')).length,0,'Expired actions must disappear');

const page=fs.readFileSync('black-friday.html','utf8');
assert.equal((page.match(/commissie/g)||[]).length,0);
assert(page.includes('href="#advertentielinks"'));
assert(page.includes('<footer id="advertentielinks">'));
console.log('Public retailer campaigns: validated official domains, no voucher code, exact expiry, Expert restrictions, internal shop links and preserved footer anchor.');

const drop={shop:'expert',id:'1234567890123',title:'Testproduct',previousCents:10000,currentCents:8000,referenceAt:'2026-12-27T00:00:00Z',checkedAt:'2026-12-28T00:00:00Z'};
assert.equal(renderer.selectDrops({schema:1,drops:[drop]},now).length,1);
for(const invalid of [{...drop,shop:'unknown'},{...drop,currentCents:11000},{...drop,id:'bad'},{...drop,checkedAt:'2026-12-29T00:00:00Z'},{...drop,checkedAt:'2026-12-23T00:00:00Z'}])assert.equal(renderer.selectDrops({schema:1,drops:[invalid]},now).length,0);
assert.equal(renderer.selectDrops({schema:1,drops:[drop,drop]},now).length,1);
assert.equal(renderer.selectDrops({schema:1,drops:[drop]},now+49*3600000).length,0);
const fullDrops=Object.keys(renderer.shops).flatMap((shop,i)=>Array.from({length:3},(_,j)=>({...drop,shop,id:String(1234567890000+i*3+j)})));
assert.equal(renderer.selectDrops({schema:1,drops:fullDrops},now).length,36);
for(const entry of fullDrops)assert.equal(renderer.dropHref(entry),'/?product='+entry.id);
assert.equal(renderer.selectDrops({schema:1,drops:[{...drop,id:'9999999999999999'}]},now).length,0);
console.log('Verified price drop rendering: all 12 shops, exact product routes, date range, duplicate, price and shop guards.');

const sale={shop:'smartphonehoesjes',title:'Wisselende sale',detail:'Selectie wisselt per dag.',source:'merchant',reviewed:true,checkedAt:'2026-12-28T02:31:00+01:00',sourceUrl:'https://www.smartphonehoesjes.nl/sale/'};
assert.equal(renderer.selectSales({publicSales:[sale]},now).length,1);
assert.equal(renderer.selectSales({publicSales:[sale]},now+49*3600000).length,0);
assert.equal(renderer.selectSales({publicSales:[{...sale,code:'WRONG'}]},now).length,0);
assert.equal(renderer.selectSales({publicSales:[{...sale,shop:'expert'}]},now).length,0);
