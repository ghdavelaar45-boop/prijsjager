'use strict';
const fs=require('node:fs'),vm=require('node:vm'),zlib=require('node:zlib'),assert=require('node:assert/strict');
const html=fs.readFileSync('index.html','utf8');
const code=html.match(/\/\/ KH kitchen categories:[\s\S]*?\/\/ End KH kitchen categories\./)[0];
const context={};vm.runInNewContext(code+'\nthis.classify=kitchenType;this.types=kitchenTypes;',context);
const examples=[['Magnetrons','Samsung combimagnetron','Magnetrons'],['Inbouwovens','Bosch oven','Ovens'],['Koffiemachines','Philips espresso','Koffiemachines'],['Airfryers','Philips Airfryer','Airfryers'],['Keukenmachines','Kenwood keukenmachine','Keukenmachines'],['Inductiekookplaten','AEG kookplaat','Kookplaten'],['Koel-vriescombinaties','Bosch koel-vriescombinatie','Koelkasten'],['Vaatwassers','Siemens vaatwasser','Vaatwassers'],['Waterkokers','Philips waterkoker','Waterkokers'],['Blenders','Ninja blender','Blenders'],['Broodroosters','Philips broodrooster','Broodroosters'],['Afzuigkappen','ETNA afzuigkap','Afzuigkappen'],['Vriezers','Liebherr vriezer','Vriezers'],['Huishouden','Bosch inbouwoven','Ovens'],['Accessoires','Koffiemachine filter',''],['Laptop','Acer laptop',''],['Koffiemachines','Waterfilter voor koffiemachine',''],['Koffiebonen','Espresso koffiebonen',''],['Koelkasten','Koelkast onderdelen','']];
for(const [type,name,expected] of examples)assert.equal(context.classify(type,name),expected,type+' '+name);
// Real merchant feed regression cases: an appliance attachment must not
// appear as the complete appliance, and explicit ovens are not microwaves.
for(const [type,name,expected] of [
 ['Vaatwasmachines','AEG FFB64627ZW 6000 SatelliteClean Vaatwasser','Vaatwassers'],
 ['Vaatwasmachines','Miele G 7380 SCVi FF','Vaatwassers'],
 ['Vaatwasseraccessoires','A1DHFLEXH 4in1 Flex Holder',''],
 ['Vaatwasseraccessoires','AEG A1DHCUTBAS Splitbare Bestekmand',''],
 ['Vaatwasseraccessoires','AEG A9SZGB01 glazenrek',''],
 ['afvoerslangen voor vaatwasmachines','Afvoerslang voor de vaatwasmachine',''],
 ['Vaatwasmachines','Vaatwasmachine onderdelen',''],
 ['Inductie inbouwkookplaten','AEG HGB64400SB Inductie kookplaat Zwart','Kookplaten'],
 ['Keramische inbouwkookplaten','Keramische kookplaat','Kookplaten'],
 ['Minikoelkasten','Exquisit KB05-V-040EW Mini-koelkast Wit','Koelkasten'],
 ['foodprocessors voor keukenmixers','Kenwood Multimolen AT320',''],
 ['ijsbereiders voor keukenmixers','Bosch MUZ5EB2 IJsbereider',''],
 ['juicers voor keukenmixers','KitchenAid 5KSM1JA Slowjuicer',''],
 ['luchtafvoerslangen voor afzuigkappen','Wpro luchtafvoerslang Ø120 mm x 1.5 m',''],
 ['melkreservoirs voor koffiezetapparaten','Jura Cool Control 1L Zwart EB',''],
 ['mengkommen voor keukenmixers','KitchenAid Roestvrijstalen Mengkom 4,8 L Radiant Copper',''],
 ['pasta opzetstukken voor keukenmixers','Kenwood KAX984ME Spaghetti maker',''],
 ['raspen voor keukenmixers','Kenwood AT340 Hoge Snelheidsrasp',''],
 ['schoonmaakmiddelen voor koffiezetapparaten',"De'Longhi Onderhoudspakket 0,5 jaar",''],
 ['Magnetrons','AEG OA5PK40K 5000 SurroundCook Inbouw Oven','Ovens'],
 ['Magnetrons','AEG TP8SB73FSB 7000 Combi Stoomoven','Ovens'],
 ['Magnetrons','AEG OO5NK40M 5000 CombiAir Inbouw Magnetron','Magnetrons'],
 ['Magnetrons','AEG TK6NK40FM 6000 CombiQuick Heteluchtoven met Magnetron','Magnetrons'],
 ['Ovens met magnetron','AEG OS5CM34MB Inbouw oven met magnetron Zwart','Ovens'],
 ['volautomatische espressomachines',"De'Longhi Dinamica Plus ECAM380.95.TB + Onderhoudspakket",'Koffiemachines']
])assert.equal(context.classify(type,name),expected,type+' '+name);
const counts=Object.fromEntries(context.types.map(t=>[t,0])),shops={};
for(const shop of ['coolblue','ep','expert','yorcom','dutchplaza']){
 const dir='data/'+shop;if(!fs.existsSync(dir+'/manifest.json'))continue;
 const m=JSON.parse(fs.readFileSync(dir+'/manifest.json'));
 shops[shop]=0;
 for(const part of m.files){
  const rows=JSON.parse(zlib.gunzipSync(fs.readFileSync(dir+'/'+part.file)));
  for(const row of rows){const type=context.classify(row[2],row[0]);if(type){counts[type]++;shops[shop]++;}if(shop==='ep'&&/\b(?:A1DHFLEXH|A1DHCUTBAS|A9SZGB01)\b/i.test(row[0])){assert.equal(row[2],'Vaatwasseraccessoires',row[0]);assert.equal(type,'',row[0]);}if(shop==='ep'&&row[2]==='Vaatwasmachines'&&!/onderdelen|accessoires|afvoerslangen|filters/i.test(row[0]))assert.equal(type,'Vaatwassers',row[0]);}
 }
}
assert.ok(Object.values(counts).reduce((a,b)=>a+b,0)>0,'At least one real kitchen product is expected');
assert.ok(Object.values(counts).filter(v=>v>0).length>=6,'At least six kitchen types should be available');
assert.ok(html.includes('renderKitchenPicks();'));assert.ok(html.includes('id="kitchenGuideStart"'));assert.ok(html.includes('value="kitchen"'));
console.log('Kitchen product listings per type:',JSON.stringify(counts));console.log('Kitchen product listings per shop:',JSON.stringify(shops));
