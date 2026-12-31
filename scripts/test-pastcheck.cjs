'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const zlib=require('node:zlib');
const C=require('../assets/pastcheck-core.js');
assert.deepEqual(C.models('Hoesje voor iPhone 16 Pro Max - zwart'),['iphone 16 pro max']);
assert(!C.models('Hoesje iPhone 16 Pro Max').includes('iphone 16'));
assert.deepEqual(C.models('Hoesje iPhone 16e'),['iphone 16e']);
assert.deepEqual(C.models('Samsung Galaxy S25 Ultra hoesje'),['galaxy s25 ultra']);
assert.deepEqual(C.models('Samsung Galaxy S25 FE hoesje'),['galaxy s25 fe']);
assert.deepEqual(C.models('Galaxy A55 (5G) hoesje'),['galaxy a55 5g']);
assert(!C.models('Galaxy A55 (5G) hoesje').includes('galaxy a55'));
assert.deepEqual(C.models('Google Pixel 9 Pro XL hoesje'),['pixel 9 pro xl']);
assert.deepEqual(C.models('iPhone 16/17 hoesje'),[]);
assert.deepEqual(C.models('iPhone 16 / Pro hoesje'),[]);
assert.deepEqual(C.models('iPhone 16 / iPhone 17 hoesje'),['iphone 16','iphone 17']);
assert.deepEqual(C.models('Galaxy S25 Edge hoesje'),[]);
assert.deepEqual(C.models('Universeel hoesje'),[]);
assert.deepEqual(C.models('iPhone 16 ProMax'),[]);
assert.equal(C.exactPhoneQuery('Samsung Galaxy S25'),'galaxy s25');
assert.equal(C.exactPhoneQuery('Galaxy S25 FE'),'galaxy s25 fe');
assert.equal(C.exactPhoneQuery('Galaxy S25+'),'galaxy s25 plus');
assert.equal(C.exactPhoneQuery('Galaxy S25 Edge'),null);
assert.equal(C.exactPhoneQuery('Galaxy S25 hoes'),null);
assert.equal(C.phoneDeviceModel('Samsung Galaxy S25 FE 256GB'), 'galaxy s25 fe');
assert.equal(C.phoneDeviceModel('Samsung Galaxy A55 128GB 5G'), 'galaxy a55 5g');
assert.equal(C.phoneDeviceModel('iPhone 16 / iPhone 17'),null);
assert.deepEqual(C.models('Hoesje niet geschikt voor Galaxy S25'),[]);
assert(!C.models('Galaxy S25 Ultra hoesje').includes(C.exactPhoneQuery('Galaxy S25')));
assert(!C.models('Galaxy S25 FE hoesje').includes(C.exactPhoneQuery('Galaxy S25')));
assert.deepEqual(C.tabletModels('Hoes voor Apple iPad 11 (2025) / iPad 10 (2022)'),['ipad 11 (2025)','ipad 10 (2022)']);
assert.deepEqual(C.tabletModels('Apple iPad Pro 11 (2025) M5 / (2024) M4'),['ipad pro 11 (2025)','ipad pro 11 (2024)']);
assert.deepEqual(C.tabletModels('Apple iPad Pro 11 (2018/2020/2021/2022)'),['ipad pro 11 (2018)','ipad pro 11 (2020)','ipad pro 11 (2021)','ipad pro 11 (2022)']);
assert.deepEqual(C.tabletModels('Apple iPad Pro 11 (2020 - 2022)'),[]);
assert(!C.tabletModels('Apple iPad Pro 11 (2025)').includes('ipad 11 (2025)'));
assert.deepEqual(C.tabletModels('Samsung Galaxy Tab S9 FE Plus'),['galaxy tab s9 fe plus']);
assert.deepEqual(C.tabletModels('Samsung Galaxy Tab S7 FE 5G'),['galaxy tab s7 fe 5g']);
assert.deepEqual(C.tabletModels('Samsung Galaxy Tab S6 Lite (2020/2022/2024)'),['galaxy tab s6 lite (2020)','galaxy tab s6 lite (2022)','galaxy tab s6 lite (2024)']);
assert.deepEqual(C.tabletModels('Samsung Galaxy Tab S6 Lite'),[]);
assert.deepEqual(C.tabletModels('Samsung Galaxy Tab S2 8 inch'),[]);
assert.deepEqual(C.tabletModels('Niet geschikt voor Galaxy Tab S9'),[]);
assert.equal(C.exactTabletQuery('Apple iPad Pro 11 (2025)'),'ipad pro 11 (2025)');
assert.equal(C.exactTabletQuery('Samsung Galaxy Tab S9 FE Plus'),'galaxy tab s9 fe plus');
assert.equal(C.exactTabletQuery('iPad Pro 11'),null);
assert.equal(C.exactTabletQuery('Samsung Galaxy Tab S9 Edge'),null);
const tabletTypes=new Set(['Tablet Cover','Tablet Screenprotector','Tablet Keyboard','Tablet Stylus Pencils']);
const tabletRows=fs.readdirSync('data/smartphonehoesjes').filter(f=>f.endsWith('.gz')).flatMap(f=>JSON.parse(zlib.gunzipSync(fs.readFileSync('data/smartphonehoesjes/'+f)))).filter(r=>tabletTypes.has(r[2]));
const tabletMatches=tabletRows.map(r=>({r,models:C.tabletModels(r[0])})).filter(p=>p.models.length);
const tabletModelSet=new Set(tabletMatches.flatMap(p=>p.models));
assert(tabletModelSet.size>0,'No exact tablet models');
assert([...tabletModelSet].every(model=>C.exactTabletQuery(model)===model),'Model must resolve from shared link');
console.log('PastCheck tablet: '+tabletMatches.length+' eligible accessories; '+tabletModelSet.size+' model labels.');


assert(C.fresh('2026-10-30T00:00:00Z',Date.parse('2026-10-31T23:59:00Z')));
assert(!C.fresh('2026-10-30T00:00:00Z',Date.parse('2026-11-01T00:01:00Z')));
assert(!C.fresh('bad'));assert(!C.fresh('2027-01-01',Date.parse('2026-10-30')));
for(const url of ['javascript:alert(1)','https://www.smartphonehoesjes.nl.evil.test/a','https://user@www.smartphonehoesjes.nl/a','https://image.coolblue.nl:444/a','http://image.coolblue.nl/a'])assert.equal(C.imageURL(url,'coolblue'),'');
assert.equal(C.imageURL('https://image.coolblue.nl/a','coolblue'),'https://image.coolblue.nl/a');
const input={purchase:55,pages:100,years:3,blackPrice:28.99,blackYield:180,colorShare:20,colorPrice:38.99,colorYield:180,includedBlack:0,includedColor:0};
assert.deepEqual(C.calculate(input),{totalPages:3600,colorPages:720,blackPacks:20,colorPacks:4,ink:735.76,total:790.76});
assert.equal(C.calculate({...input,blackYield:0}),null);
assert.equal(C.calculate({...input,colorPrice:NaN}),null);
assert.equal(C.calculate({...input,blackPrice:NaN}),null);
assert.equal(C.calculate({...input,purchase:-5}),null);
assert.equal(C.calculate({...input,colorShare:101}),null);
assert.equal(C.calculate({...input,colorShare:0,colorPrice:NaN,colorYield:NaN}).colorPacks,0);
assert.equal(C.calculate({...input,includedBlack:3600}).blackPacks,0);
assert.equal(C.calculate({...input,pages:1,years:1}).blackPacks,1);
assert.equal(C.calculate({...input,pages:0}).ink,0);
// Every exact printer/ink title must resolve to the intended category in today's real catalog.
const data=JSON.parse(fs.readFileSync('assets/pastcheck-models.json'));
const rows=fs.readdirSync('data/coolblue').filter(f=>f.endsWith('.gz')).flatMap(f=>JSON.parse(zlib.gunzipSync(fs.readFileSync('data/coolblue/'+f))));
// Catalog availability changes between feed refreshes. Missing products are reported,
 // never fabricated or treated as a matching product.
const S=require('../assets/catalog-shops.js');
const printerCats={expert:['Printers','All-in-one printers','Laser printers','Inkjet printers'],yorcom:['Printers'],ep:['printers']};
const shops=Object.fromEntries(Object.keys(printerCats).map(shop=>[shop,fs.readdirSync('data/'+shop).filter(f=>f.endsWith('.gz')).flatMap(f=>JSON.parse(zlib.gunzipSync(fs.readFileSync('data/'+shop+'/'+f))))]));
const aliases=new Set();let aliasCount=0;
let availablePrinters=0, verifiedInks=0;
for(const p of data.printers){
 const printerMatches=rows.filter(r=>r[0]===p.name&&r[2]==='printers');
 assert(printerMatches.length<=1,'Duplicate printer: '+p.name);
 let available=printerMatches.length>0;
 for(const [shop,titles] of Object.entries(p.shopTitles||{})){
  assert(printerCats[shop],shop);
  for(const title of titles){
   const key=shop+':'+title;assert(!aliases.has(key),'Printer alias assigned to multiple models: '+key);aliases.add(key);
   const ms=shops[shop].filter(r=>r[0]===title&&printerCats[shop].includes(r[2]));
   for(const r of ms){assert(S.validRow(r,S.shops[shop]),key);assert(S.productLink({url:r[8],id:r[4],type:r[2]},S.shops[shop],C.norm),key);aliasCount++;available=true;}
  }
 }
 if(available)availablePrinters++;else console.warn('PastCheck unavailable printer: '+p.name);
 for(const title of p.inks){
  const matches=rows.filter(r=>r[0]===title);
  assert(matches.length<=1,'Duplicate ink: '+title);
  if(matches.length===0){console.warn('PastCheck unavailable ink for '+p.name+': '+title);continue;}
  assert(['cartridges','toners','inktflesjes'].includes(matches[0][2]),title);
  verifiedInks++;
 }
 assert(!p.inks.some(t=>t.includes('PG-585')));
 assert(p.source.startsWith('https://'));
 assert(!p.black||p.inks.includes(p.black));
 assert(!p.colorInk||p.inks.includes(p.colorInk));
 if(p.colorInks){assert.equal(p.colorInks.length,3);assert.equal(new Set(p.colorInks).size,3);assert(p.colorInks.every(t=>p.inks.includes(t)));}
 if(p.blackYield)assert(Number.isInteger(p.blackYield)&&p.blackYield>0);
}
assert.equal(new Set(data.printers.map(p=>p.name)).size,data.printers.length);
assert(data.printers.length>=75);
const byName = name => data.printers.find(p=>p.name===name);
assert(byName('Brother DCP-L8630CDW').inks.every(t=>/^Brother TN-625(?: |$)/i.test(t)));
assert(byName('Brother MFC-J6975DW').inks.every(t=>/^Brother LC-528(?: |$)/i.test(t)));
assert(byName('Canon PIXMA TR4755i').inks.every(t=>/^Canon (PG-575|CL-576)/.test(t)));
assert(byName('Canon PIXMA TS7550i').inks.every(t=>/^Canon (PG-595|CL-586)/.test(t)));
assert(!byName('Canon PIXMA TS9550a').inks.some(t=>/fotoblauw/i.test(t)));
assert(byName('HP OfficeJet Pro 8122e').inks.every(t=>/^HP 924 /.test(t)));
assert(byName('HP OfficeJet Pro 9132e').inks.every(t=>/^HP 937 /.test(t)));
assert(byName('HP Envy Photo 7930 All-in-One').inks.every(t=>/^HP 303(?:XL)? /.test(t)));
assert(byName('Epson Expression Home XP-2200').inks.every(t=>/^Epson 604 /.test(t)));
assert(byName('Epson EcoTank ET-5805').inks.every(t=>/^Epson 113 /.test(t)));
assert(aliasCount>0,'Expected verified non-Coolblue printer offers');
assert(availablePrinters>0,'No configured PastCheck printers available in catalog');
assert(verifiedInks>0,'No configured PastCheck ink or toner available in catalog');
console.log('PastCheck catalog availability: '+availablePrinters+' distinct verified models; '+aliasCount+' confirmed offers at other shops; '+verifiedInks+' ink/toner matches.');
console.log('PastCheck: variant isolation, incomplete names, stale prices, unsafe images, whole-pack costs and real catalog mappings passed.');

// Preserve the other footer information, without the removed Advertentielinks paragraph.
const pastHtml=fs.readFileSync('pastcheck-exact.html','utf8'),pastJs=fs.readFileSync('assets/pastcheck-exact.js','utf8');
assert(!/commissie|advertentielink/i.test(pastJs),'PastCheck repeats affiliate disclosure in dynamic content');
assert(!/commissie/i.test(pastHtml.slice(0,pastHtml.indexOf('<footer>'))),'PastCheck repeats commission before footer');
assert(!pastHtml.includes('Advertentielinks:')&&/<footer>[\s\S]*Je bestelt bij de winkel\. Commissie bepaalt de selectievolgorde niet\./.test(pastHtml),'Preserve other footer information without removed paragraph');
assert(pastJs.includes('&a=3124230&m='),'Awin publisher tracking must remain unchanged');

// A fast confirmation is available only for the full, uniquely matched model.
const vm=require('node:vm');
const exactCtx=vm.createContext({C});
vm.runInContext(pastJs.slice(pastJs.indexOf('function exactModelChoice('),pastJs.indexOf('function refreshExactModelAction(')),exactCtx);
assert.equal(exactCtx.exactModelChoice('iPhone 16 Pro',['iphone 16','iphone 16 pro','iphone 16 pro max']),'iphone 16 pro');
assert.equal(exactCtx.exactModelChoice('iPhone 16 P',['iphone 16 pro']),'');
assert.equal(exactCtx.exactModelChoice('Galaxy S25',['galaxy s25 ultra']),'');
assert.equal(exactCtx.exactModelChoice('HP 3200',['HP 3200','hp  3200']),'');
assert.equal(exactCtx.exactModelChoice('',['iphone 16']),'');
for(const prefix of ['phone','tablet','printer'])assert.match(pastHtml,new RegExp('id="'+prefix+'Exact" hidden'));
assert(pastJs.includes("if(!selected||$('printerModel').value!==selected)selectPrinter()"),'Typing must not reset edited calculator fields for the same selected model');
console.log('PastCheck exact-model confirmation: full and unique names only; partial, other variants and ambiguous matches rejected.');
