'use strict';
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const html=fs.readFileSync('index.html','utf8');
const ctx={};vm.runInNewContext(html.match(/function accessoryFamilyFor\(p\)\{[\s\S]*?\n\}/)[0]+';this.classify=accessoryFamilyFor;',ctx);
const fixtures=[
 ['drones','DJI Mini 4 Pro','drones'],['drones','DJI Mini 5 Pro','drones'],['drones','DJI Air 3S','drones'],['drones','HOVERAir Aqua Basic Combo','drones'],['accu’s voor drones','DJI Mini 4 Pro accu',null],['accessoiresets voor drones','DJI Mini 5 Pro kit',null],['lensfilters','Freewell DJI Air 3S filters',null],['tablets','Apple iPad 11 2025','tablets'],['tablet hoesjes','Apple iPad hoesje',null],['smartwatches','Apple Watch Series 10','watches'],['Smartwatch Strap','Apple Watch bandje',null],['mobiele telefoons','iPhone 17 Pro','phones'],['mobiele telefoons','Gigaset Comfort 600R-SIM',null],['action camera\'s','GoPro HERO 13','camera'],['systeemcamera\'s','Canon EOS R50','photocamera'],['accu\'s voor camera\'s','GoPro accu',null],['monitoren','Acer Nitro XV322QKKV','monitors'],['laptops','Acer Aspire','laptops'],['televisies','LG OLED','tv'],['oordopjes','Apple AirPods','earbuds'],['hoofdtelefoons','Sony WH-1000XM5','headphones']];
for(const [feedType,name,want] of fixtures)assert.equal(ctx.classify({feedType,name,fullFeedSource:'coolblue'}),want,`${feedType}: ${name}`);
assert.equal(ctx.classify({feedType:'Smartphones',name:'iPhone hoes',fullFeedSource:'smartphonehoesjes'}),null);
assert.equal(ctx.classify({cat:'Elektronica',name:'DJI Mini 4 Pro'}),'drones');
assert.ok(html.includes("phoneDemo.classList.toggle('hidden',activeFamily!=='phones')"));
assert.ok(html.includes('accessoryRenderProducts(previousAccessoryId)'));
assert.ok(html.includes('content.append(specs,buildAccessoryPreview(p))'));
const schema=JSON.parse(html.match(/<script type="application\/ld\+json">([^<]+)<\/script>/)[1]);
assert.equal(schema['@graph'][1]['@type'],'WebSite');
assert.equal(schema['@graph'][0].name,'KoopHelder');
assert.equal([...html.matchAll(/<link rel="canonical"/g)].length,0);
assert.ok(html.includes("link.rel='canonical'"));
assert.ok(html.includes("canonical=base+'/?product='+encodeURIComponent(id)"));
assert.ok(html.includes('const id=requestedProductId(u)'));
// Category assignments use exactly classified hardware, not model mentions in unrelated accessories.
vm.runInNewContext(html.match(/function categoryFor\(p\)\{[^\n]*\}/)[0]+';this.categoryFor=categoryFor;',ctx);
// categoryFor is evaluated against the same feed-type classifier.
for(const [type,name,want] of [['drones','DJI Mini 5 Pro','Drones'],["accu's voor drones",'DJI Mini 5 Pro accu','Accessoires'],['tablets','Apple iPad','Tablets'],["systeemcamera's",'Canon EOS R50','Camera’s'],['smartwatches','Apple Watch','Smartwatches'],['monitoren','Acer Nitro','Monitoren'],['mobiele telefoons','iPhone 17','Smartphones']])assert.equal(ctx.categoryFor({type,name,source:'coolblue'}),want);
for(const file of ['drones-vergelijken.html','cameras-vergelijken.html','monitoren-vergelijken.html','tablets-vergelijken.html','smartwatches-vergelijken.html','keukenapparatuur-vergelijken.html']){const guide=fs.readFileSync(file,'utf8');assert.ok(guide.includes('href="https://www.mijnkoophelder.nl/'+file+'"'));assert.ok(html.includes('href="/'+file+'"'));assert.ok(fs.readFileSync('sitemap.xml','utf8').includes('/'+file));}
// A real misclassified tablet bundle must keep its hardware family, not the phone family.
const tablet={id:42335849100,type:'mobiele telefoons',name:'Samsung Galaxy Tab S11 512GB Wifi Grijs + Oplader 25 Watt Zw',source:'coolblue'};
assert.equal(ctx.classify(tablet),'tablets');
assert.equal(ctx.categoryFor(tablet),'Tablets');
assert.equal(ctx.classify({...tablet,type:'Smartphones'}),'tablets');
assert.equal(ctx.classify({...tablet,type:'tablet hoesjes'}),null);
assert.equal(ctx.classify({...tablet,name:'Samsung Galaxy S25 256GB 5G'}),'phones');
// All Bax products in the observed "Tabletcomputers" category are stands,
// holders and other music-performance accessories, not tablet computers.
const baxHolder={source:'bax',type:'Tabletcomputers',name:'AirTurn Manos tablet houder'};
assert.equal(ctx.classify(baxHolder),null);
assert.equal(ctx.categoryFor(baxHolder),'Accessoires');
assert.equal(ctx.categoryFor({...baxHolder,type:'Tabletaccessoires'}),'Accessoires');
assert.equal(ctx.categoryFor({source:'ep',type:'Tabletcomputers',name:'Acer Iconia A12 A12-11MN-A2JT'}),'Tablets');
assert.equal(ctx.categoryFor({source:'coolblue',type:'schoonmaakmiddelen voor koffiezetapparaten',name:"De'Longhi Onderhoudspakket 0,5 jaar"}),'Accessoires');
assert.equal(ctx.categoryFor({source:'coolblue',type:'raspen voor keukenmixers',name:'Kenwood AT340 Hoge Snelheidsrasp'}),'Accessoires');
assert.equal(ctx.categoryFor({source:'expert',type:'TV meubels',name:'Vogel&apos;S EPC6545 TV meubel'}),'Accessoires');
assert.ok(html.includes('type:catalogType,image'));
assert.ok(html.includes("accessoryFamilyFor({source:which,type:r[2],name:r[0]})==='tablets'"));
assert.ok(html.includes("names.get(p.name)>1?p.name+' · '"));
const pricing={price:1099,delivery:0,total:1099,available:true};
const display={window:{KHExactPrices:{values:()=>pricing}},offersOf:p=>p.offers,euro:n=>'€'+n,coolbluePriceNote:()=> 'Feedprijs'};
vm.runInNewContext(html.match(/function productSpecText\(p\)\{[^\n]*\}/)[0]+html.match(/function comparisonOfferRows\(p\)\{[^\n]*\}/)[0]+';this.spec=productSpecText;this.rows=comparisonOfferRows;',display);
assert.match(display.spec({feedDescription:true,spec:'Samsung'}),/Niet afzonderlijk aangeleverd/);
assert.equal(display.spec({spec:'Bekende handmatige kenmerken'}),'Bekende handmatige kenmerken');
const offer={feedDescription:true,offers:[{}]};
assert.equal(Object.fromEntries(display.rows(offer)).Totaalprijs,'€1099');
pricing.delivery=null;pricing.total=null;
assert.equal(Object.fromEntries(display.rows(offer)).Bezorgkosten,'Onbekend');
assert.equal(Object.fromEntries(display.rows(offer)).Totaalprijs,'Onbekend');
pricing.price=null;pricing.available=false;
assert.equal(Object.fromEntries(display.rows(offer)).Productprijs,'Zie winkel');
assert.equal(display.rows({...offer,exactMatch:{}}).length,0);
console.log('Accessoirecontext: 22 feed- en modeltests; telefoonblok alleen bij smartphones; canonieke URL en organisatiegegevens gecontroleerd.');

assert.equal(ctx.categoryFor({source:'ep',type:'Vaatwasseraccessoires',name:'A1DHFLEXH 4in1 Flex Holder'}),'Accessoires');
