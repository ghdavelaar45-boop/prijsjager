'use strict';
const fs=require('node:fs'),vm=require('node:vm'),zlib=require('node:zlib'),assert=require('node:assert/strict');
const html=fs.readFileSync('index.html','utf8');
const code=html.match(/\/\/ KH kitchen categories:[\s\S]*?\/\/ End KH audiovisual categories\./)[0];
const context={};vm.runInNewContext(code+'\nthis.classify=avType;this.kitchen=kitchenType;this.types=avTypes;this.labels=avLabels;this.category=avCategory;',context);
const examples=[['Televisies','Sony Bravia 55','Televisies'],['Bluetooth speakers','JBL Charge','Speakers'],['Koptelefoons','Sony WH-1000XM5','Bluetooth-koptelefoons'],['Oordopjes','Apple AirPods','In-ear-oortjes'],['Soundbars','Samsung Soundbar','Soundbars'],['Subwoofers','KEF Subwoofer','Subwoofers'],['AV-receivers','Denon AVR','Receivers'],['Versterkers','Marantz versterker','Versterkers'],['Platenspelers','Pro-Ject draaitafel','Platenspelers'],['CD-spelers','Marantz CD-speler','Cd-spelers'],['Hifi sets','Denon hifi set','Hifi-sets'],['Radio’s','DAB radio','Radio’s'],['Beamers','Epson beamer','Projectoren'],['Blu-ray spelers','Sony Blu-ray speler','Blu-ray-spelers'],['Speaker accessoires','speaker kabel',''],['Speakers','Speakerstandaard',''],['Hoofdtelefoons','Hoofdtelefoon kabel',''],['Televisies','TV-beugel',''],['Laptops','Acer laptop',''],['TV & audio','JBL soundbar','Soundbars'],['DVD-spelers','Sony DVD-speler','Blu-ray-spelers']];
for(const [type,name,expected] of examples)assert.equal(context.classify(type,name),expected,type+' '+name);
const labels=Array.from(context.types,t=>context.labels[t]);assert.deepEqual(labels,labels.slice().sort((a,b)=>a.localeCompare(b,'nl')));
const counts=Object.fromEntries(context.types.map(t=>[t,0])),images={...counts},shops={};
for(const shop of ['coolblue','ep','expert','yorcom','dutchplaza','hobo','bax']){
 const dir='data/'+shop;if(!fs.existsSync(dir+'/manifest.json'))continue;
 const m=JSON.parse(fs.readFileSync(dir+'/manifest.json'));shops[shop]=0;
 for(const part of m.files){
  const rows=JSON.parse(zlib.gunzipSync(fs.readFileSync(dir+'/'+part.file)));
  for(const row of rows){const type=(['coolblue','ep','expert','yorcom','dutchplaza'].includes(shop)&&context.kitchen(row[2],row[0]))?'':context.classify(row[2],row[0]);if(type){counts[type]++;shops[shop]++;if(row[3])images[type]++;}}
 }
}
assert.ok(Object.values(counts).filter(v=>v>0).length>=5,'At least five actual categories expected');
for(const t of context.types)if(counts[t])assert.ok(images[t]>0,'Expected at least one merchant image for '+t);
assert.ok(html.includes('renderKitchenPicks();renderPhotoPicks();'));
console.log('AV product listings:',JSON.stringify(counts));console.log('AV images:',JSON.stringify(images));console.log('AV shops:',JSON.stringify(shops));
