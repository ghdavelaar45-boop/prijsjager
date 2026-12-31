'use strict';
const fs=require('node:fs'),vm=require('node:vm'),zlib=require('node:zlib'),assert=require('node:assert/strict');
const html=fs.readFileSync('index.html','utf8');
const code=html.match(/\/\/ KH kitchen categories:[\s\S]*?\/\/ End KH audiovisual categories\./)[0];
const context={};vm.runInNewContext(code+'\nthis.classify=avType;this.kitchen=kitchenType;this.types=avTypes;this.labels=avLabels;this.category=avCategory;',context);
const examples=[['Televisies','Sony Bravia 55','Televisies'],['Bluetooth speakers','JBL Charge','Speakers'],['Koptelefoons','Sony WH-1000XM5','Bluetooth-koptelefoons'],['Oordopjes','Apple AirPods','In-ear-oortjes'],['Soundbars','Samsung Soundbar','Soundbars'],['Subwoofers','KEF Subwoofer','Subwoofers'],['AV-receivers','Denon AVR','Receivers'],['Versterkers','Marantz versterker','Versterkers'],['Platenspelers','Pro-Ject draaitafel','Platenspelers'],['CD-spelers','Marantz CD-speler','Cd-spelers'],['Hifi sets','Denon hifi set','Hifi-sets'],['Radio’s','DAB radio','Radio’s'],['Beamers','Epson beamer','Projectoren'],['Blu-ray spelers','Sony Blu-ray speler','Blu-ray-spelers'],['Speaker accessoires','speaker kabel',''],['Speakers','Speakerstandaard',''],['Hoofdtelefoons','Hoofdtelefoon kabel',''],['Televisies','TV-beugel',''],['Laptops','Acer laptop',''],['TV & audio','JBL soundbar','Soundbars'],['DVD-spelers','Sony DVD-speler','Blu-ray-spelers']];
for(const [type,name,expected] of examples)assert.equal(context.classify(type,name),expected,type+' '+name);
assert.equal(context.classify('TV meubels','Vogel&apos;S EPC6545 TV meubel'),'');
assert.equal(context.classify('Televisies','LG OLED C5 55 inch'),'Televisies');
const labels=Array.from(context.types,t=>context.labels[t]);assert.deepEqual(labels,labels.slice().sort((a,b)=>a.localeCompare(b,'nl')));
const counts=Object.fromEntries(context.types.map(t=>[t,0])),images={...counts},shops={};
for(const shop of ['coolblue','ep','expert','yorcom','dutchplaza','hobo','bax','audioshop']){
 const dir='data/'+shop;if(!fs.existsSync(dir+'/manifest.json'))continue;
 const m=JSON.parse(fs.readFileSync(dir+'/manifest.json'));shops[shop]=0;
 for(const part of m.files){
  const rows=JSON.parse(zlib.gunzipSync(fs.readFileSync(dir+'/'+part.file)));
  for(const row of rows){const type=(shop==='audioshop'&&/(?:accessoire|onderdelen|kabel)/i.test(row[2]))?'':(['coolblue','ep','expert','yorcom','dutchplaza'].includes(shop)&&context.kitchen(row[2],row[0]))?'':context.classify(row[2],row[0]);if(type){counts[type]++;shops[shop]++;if(row[3])images[type]++;}}
 }
}
assert.ok(Object.values(counts).filter(v=>v>0).length>=5,'At least five actual categories expected');
for(const t of context.types)if(counts[t])assert.ok(images[t]>0,'Expected at least one merchant image for '+t);
assert.ok(html.includes('renderKitchenPicks();renderPhotoPicks();'));
console.log('AV product listings:',JSON.stringify(counts));console.log('AV images:',JSON.stringify(images));console.log('AV shops:',JSON.stringify(shops));

assert.ok(html.includes('id="avGuideStart"'));
assert.ok(html.includes('value="av"'));
assert.ok(html.includes('data-elite-category="Beeld &amp; Geluid"'));
const filterCode=html.match(/function avGroupForProduct\(p\)[\s\S]*?(?=function renderAudioTypes)/)[0];
const filterCtx={category:'Beeld & Geluid',audioType:'Alle audio',avTypes:context.types};
vm.runInNewContext(filterCode+'\nthis.matches=categoryMatches;this.subtype=subtypeMatches;',filterCtx);
for(const type of context.types){const p={fullFeedSource:'coolblue',cat:context.category(type),avGroup:type};assert.ok(filterCtx.matches(p));assert.ok(filterCtx.subtype(p));}
assert.equal(filterCtx.matches({fullFeedSource:'coolblue',cat:'Keukenapparatuur',avGroup:''}),false);
assert.equal(filterCtx.matches({fullFeedSource:'coolblue',cat:'Audio',avGroup:''}),false);
filterCtx.audioType='Soundbars';
assert.equal(filterCtx.subtype({fullFeedSource:'coolblue',avGroup:'Speakers'}),false);
assert.equal(filterCtx.subtype({fullFeedSource:'coolblue',avGroup:'Soundbars'}),true);
assert.ok(html.includes("loaded.filter(p=>p.avGroup).map"));
for(const id of ['avDiscovery','kitchenDiscovery']){const section=html.match(new RegExp('<section[^>]*id="'+id+'"[\\s\\S]*?</section>'))[0];assert.ok(section.includes('class="kitchenActions"'));assert.ok(section.includes('class="kitchenAdvice"'));assert.ok(section.includes('class="primary"'));assert.ok(section.includes('class="secondary"'));}
console.log('AV parity: same action classes, real aggregate product filter and AV guide verified.');

const shopNav=html.match(/<nav class="shopBrowse"[\s\S]*?<\/nav>/)[0];
assert.equal([...shopNav.matchAll(/<img\b/g)].length,12);
assert.equal([...shopNav.matchAll(/<a\b/g)].length,12);
assert.ok(html.indexOf('id="winkeloverzicht"')>html.indexOf('id="sectionOverlay"'));
assert.ok(html.indexOf('id="winkeloverzicht"')<html.indexOf('id="footer"'));
assert.ok(html.indexOf('id="grid"')<html.indexOf('id="winkeloverzicht"'));
assert.ok(html.includes('href="#winkeloverzicht"'));
assert.ok(html.includes("revealInPanel($('winkeloverzicht'))"));
assert.ok(html.includes('#winkeloverzicht .shopBrowse{display:grid;grid-template-columns:repeat(3,minmax(0,1fr))'));
console.log('Retailer layout: twelve cards after catalog and before footer, with jump link.');

assert.ok(html.indexOf('id="khOffersTitle"')<html.indexOf('id="eliteDiscover"'));
assert.ok(html.includes('id="hoofdmenu"><a href="/?pagina=producten">Producten</a>'));
assert.ok(html.includes("['producten','keuzehulp','pastcheck','accessoires','koopgids','werkwijze','favorieten']"));
const shopNames=[...shopNav.matchAll(/class="shopBrowseName">([^<]+)/g)].map(m=>m[1]);
assert.deepEqual(shopNames,shopNames.slice().sort((a,b)=>a.localeCompare(b,'nl')));
assert.ok(html.includes('@media(min-width:1100px){#homeContent .photoDiscovery .photoPicks{grid-template-columns:repeat(5,minmax(0,1fr))}}'));
console.log('Responsive layout, alphabetical retailer cards and product-first menu verified.');

const startNav=html.match(/<nav class="kh-start-grid"[\s\S]*?<\/nav>/)[0];
assert.equal([...startNav.matchAll(/class="kh-start-card"/g)].length,9);
assert.ok(startNav.indexOf('id="shareHome"') > startNav.indexOf('href="#winkeloverzicht"'));
assert.ok(startNav.includes('<button class="kh-start-card" id="shareHome" type="button" aria-haspopup="dialog"'));
assert.ok(html.includes("$('shareHome').onclick=()=>khOpenShare('KoopHelder');"));
assert.ok(html.includes("$('shareSite').onclick=()=>khOpenShare('KoopHelder');"));
for(const href of ['/?pagina=producten','/black-friday.html','/?pagina=keuzehulp','/?pagina=pastcheck','/?pagina=accessoires','/?pagina=koopgids','#favorieten','#winkeloverzicht'])assert.ok(startNav.includes('href="'+href+'"'));
assert.ok(html.indexOf('class="kh-start-grid"')<html.indexOf('id="khRouteStorage"'));
assert.ok(html.includes('id="khRouteStorage" hidden'));
for(const id of ['eliteDiscover','avDiscovery','kitchenDiscovery'])assert.ok(html.indexOf('id="'+id+'"')>html.indexOf('id="producten"'));
assert.ok(html.indexOf('id="kitchenDiscovery"')<html.indexOf('id="grid"'));
assert.ok(html.includes('class="hero kh-start"'));
assert.equal([...html.matchAll(/id="searchForm"/g)].length,1);
assert.ok(html.includes('#homeContent .kh-start-grid{grid-template-columns:minmax(0,1fr)'));
console.log('Compact start navigation: eight routes plus sharing, product categories retained, desktop/mobile layout verified.');

const compactPages=['black-friday.html','coolblue.html','accessoires.html','acer.html','lg.html','hobo.html','yorcom.html','ep.html','expert.html','bax.html','audioshop.html','pastcheck-exact.html','koptelefoon-kiezen.html','laptops-vergelijken.html','smartphones-vergelijken.html','televisies-vergelijken.html','audio-vergelijken.html'];
for(const page of compactPages){
 const pageHtml=fs.readFileSync(page,'utf8');
 assert.ok(/\/assets\/kh-compact-pages\.css\?v=\d+/.test(pageHtml),page+' compact style missing');
 assert.ok(pageHtml.includes('class="kh-standalone'),page+' scope missing');
}
const compactCss=fs.readFileSync('assets/kh-compact-pages.css','utf8');
assert.ok(compactCss.includes('--kh-content:1712.5px'));
assert.ok(compactCss.includes('.kh-offers #actieLijst>.shop:has(.deal)'));
assert.ok(compactCss.includes('grid-template-columns:repeat(3,minmax(0,1fr))'));
assert.ok(html.includes('id="kh-compact-internal-dec10"'));
assert.ok(html.includes('#sectionOverlay .sectionDialog,#detailModal .modalBox{width:100%;max-width:1712.5px}'));
console.log('Compact width and menu styles are applied across all linked pages.');

assert.ok(!html.includes('navigator.share'));
assert.ok(html.includes('id="khShareDialog"'));
assert.ok(html.includes("const url='https://www.mijnkoophelder.nl/'+(productId===undefined?'':'?product='+encodeURIComponent(productId))"));
assert.ok(html.includes("copy.onclick=()=>khOpenShare(p.name+' | KoopHelder',p.id)"));
const shareCode=html.match(/function khShareTargets\(title,url\)\{[\s\S]*?(?=function khOpenShare)/)[0];
const shareCtx={};vm.runInNewContext(shareCode+'\nthis.targets=khShareTargets;',shareCtx);
const shareUrl='https://www.mijnkoophelder.nl/?product=123';
const shareLinks=Object.fromEntries(shareCtx.targets('Test & KoopHelder',shareUrl));
assert.equal(Object.keys(shareLinks).length,12);
for(const label of ['WhatsApp','Facebook','Telegram','LinkedIn','X','E-mail','SMS','Reddit','Pinterest'])assert.ok(shareLinks[label].includes(encodeURIComponent(shareUrl)),label);
assert.equal(shareLinks.Instagram,'https://www.instagram.com/direct/inbox/');
assert.equal(shareLinks.Signal,null);
assert.equal(shareLinks.Messenger,null);
const pin=new URL(shareLinks.Pinterest);
assert.equal(pin.origin,'https://www.pinterest.com');
assert.equal(pin.searchParams.get('url'),shareUrl);
assert.equal(pin.searchParams.get('media'),'https://www.mijnkoophelder.nl/assets/koophelder-social-preview.png');
assert.equal(pin.searchParams.get('description'),'Test & KoopHelder');
assert.ok(html.includes("document.createElement(href?'a':'button')"));
assert.ok(html.includes('if(await copyLink())'));
assert.ok(html.includes('navigator.clipboard.writeText(url)'));
assert.ok(html.includes('a.dataset.platform=name'));
for(const label of ['Signal','Messenger','Pinterest'])assert.ok(html.includes('data-platform="'+label+'"'));
assert.ok(html.includes('justify-content:flex-start;text-align:left'));
assert.ok(html.includes('grid-template-columns:repeat(4,minmax(0,1fr))'));
assert.ok(html.includes('grid-template-columns:repeat(2,minmax(0,1fr))'));
console.log('Public sharing: canonical URLs, explicit destinations, no personal-device share picker.');
