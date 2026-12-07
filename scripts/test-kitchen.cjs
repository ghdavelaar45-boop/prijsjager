'use strict';
const fs=require('node:fs'),vm=require('node:vm'),zlib=require('node:zlib'),assert=require('node:assert/strict');
const html=fs.readFileSync('index.html','utf8');
const code=html.match(/\/\/ KH kitchen categories:[\s\S]*?\/\/ End KH kitchen categories\./)[0];
const context={};vm.runInNewContext(code+'\nthis.classify=kitchenType;this.types=kitchenTypes;',context);
const examples=[['Magnetrons','Samsung combimagnetron','Magnetrons'],['Inbouwovens','Bosch oven','Ovens'],['Koffiemachines','Philips espresso','Koffiemachines'],['Airfryers','Philips Airfryer','Airfryers'],['Keukenmachines','Kenwood keukenmachine','Keukenmachines'],['Inductiekookplaten','AEG kookplaat','Kookplaten'],['Koel-vriescombinaties','Bosch koel-vriescombinatie','Koelkasten'],['Vaatwassers','Siemens vaatwasser','Vaatwassers'],['Waterkokers','Philips waterkoker','Waterkokers'],['Blenders','Ninja blender','Blenders'],['Broodroosters','Philips broodrooster','Broodroosters'],['Afzuigkappen','ETNA afzuigkap','Afzuigkappen'],['Vriezers','Liebherr vriezer','Vriezers'],['Huishouden','Bosch inbouwoven','Ovens'],['Accessoires','Koffiemachine filter',''],['Laptop','Acer laptop',''],['Koffiemachines','Waterfilter voor koffiemachine',''],['Koffiebonen','Espresso koffiebonen',''],['Koelkasten','Koelkast onderdelen','']];
for(const [type,name,expected] of examples)assert.equal(context.classify(type,name),expected,type+' '+name);
const counts=Object.fromEntries(context.types.map(t=>[t,0])),shops={};
for(const shop of ['coolblue','ep','expert','yorcom','dutchplaza']){
 const dir='data/'+shop;if(!fs.existsSync(dir+'/manifest.json'))continue;
 const m=JSON.parse(fs.readFileSync(dir+'/manifest.json'));
 shops[shop]=0;
 for(const part of m.files){
  const rows=JSON.parse(zlib.gunzipSync(fs.readFileSync(dir+'/'+part.file)));
  for(const row of rows){const type=context.classify(row[2],row[0]);if(type){counts[type]++;shops[shop]++;}}
 }
}
assert.ok(Object.values(counts).reduce((a,b)=>a+b,0)>0,'At least one real kitchen product is expected');
assert.ok(Object.values(counts).filter(v=>v>0).length>=6,'At least six kitchen types should be available');
assert.ok(html.includes('renderKitchenPicks();'));assert.ok(html.includes('id="kitchenGuideStart"'));assert.ok(html.includes('value="kitchen"'));
console.log('Kitchen product listings per type:',JSON.stringify(counts));console.log('Kitchen product listings per shop:',JSON.stringify(shops));
