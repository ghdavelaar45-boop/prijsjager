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
assert.ok(html.includes('content.append(dataSource,buildAccessoryPreview(p))'));
const schema=JSON.parse(html.match(/<script type="application\/ld\+json">([^<]+)<\/script>/)[1]);
assert.equal(schema['@graph'][1]['@type'],'WebSite');
assert.equal(schema['@graph'][0].name,'KoopHelder');
assert.equal([...html.matchAll(/<link rel="canonical"/g)].length,0);
assert.ok(html.includes("link.rel='canonical'"));
assert.ok(html.includes("canonical=base+'/?product='+encodeURIComponent(pid)"));
// Category assignments use exactly classified hardware, not model mentions in unrelated accessories.
vm.runInNewContext(html.match(/function categoryFor\(p\)\{[^\n]*\}/)[0]+';this.categoryFor=categoryFor;',ctx);
// categoryFor is evaluated against the same feed-type classifier.
for(const [type,name,want] of [['drones','DJI Mini 5 Pro','Drones'],["accu's voor drones",'DJI Mini 5 Pro accu','Accessoires'],['tablets','Apple iPad','Tablets'],["systeemcamera's",'Canon EOS R50','Camera’s'],['smartwatches','Apple Watch','Smartwatches'],['monitoren','Acer Nitro','Monitoren'],['mobiele telefoons','iPhone 17','Smartphones']])assert.equal(ctx.categoryFor({type,name,source:'coolblue'}),want);
for(const file of ['drones-vergelijken.html','cameras-vergelijken.html','monitoren-vergelijken.html','tablets-vergelijken.html','smartwatches-vergelijken.html','keukenapparatuur-vergelijken.html']){const guide=fs.readFileSync(file,'utf8');assert.ok(guide.includes('href="https://www.mijnkoophelder.nl/'+file+'"'));assert.ok(html.includes('href="/'+file+'"'));assert.ok(fs.readFileSync('sitemap.xml','utf8').includes('/'+file));}
console.log('Accessoirecontext: 22 feed- en modeltests; telefoonblok alleen bij smartphones; canonieke URL en organisatiegegevens gecontroleerd.');
