'use strict';
// Runtime smoke test with real catalog files and a small DOM stand-in.
// No affiliate navigation or external network requests are performed.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict');
const {webcrypto}=require('node:crypto');
const root=path.resolve(__dirname,'..');
const policySource=fs.readFileSync(path.join(root,'assets/catalog-shops.js'),'utf8');
const catalogSource=fs.readFileSync(path.join(root,'assets/accessoires-catalog.js'),'utf8');
const policy=require('../assets/catalog-shops.js');
const C=require('../assets/pastcheck-core.js');
const coreSource=fs.readFileSync(path.join(root,'assets/pastcheck-core.js'),'utf8');
class Element{
 constructor(tag='div',text='',value=''){this.tagName=tag;this.textContent=text;this.children=[];this.value=value;this.disabled=false;this.hidden=false;this.attrs={};this.handlers={};this.className='';this.style={}}
 get options(){return this.children}
 append(...nodes){for(const node of nodes)this.children.push(node)}
 replaceChildren(...nodes){this.children=[];for(const node of nodes){if(node.tagName==='fragment')this.children.push(...node.children);else this.children.push(node)}}
 setAttribute(k,v){this.attrs[k]=String(v)}
 addEventListener(event,fn){this.handlers[event]=fn}
 scrollIntoView(){}
}
class Option extends Element{constructor(text,value){super('option',text,value)}}
async function waitFor(fn,timeout=10000){const t=Date.now();while(!fn()){if(Date.now()-t>timeout)throw Error('catalog runtime timeout');await new Promise(r=>setTimeout(r,10));}}
async function makeCatalog(shop,fail=false,stale=false){
 const ids=['catalogStatusMessage','catalogRetry','accessoryCatalog','accessoryQuery','accessoryType','accessoryBrand','deviceBrand','deviceModel','deviceModels','exactModelNote','accessorySort','filterSummary','clearAccessoryFilters','accessoryResults','accessoryPage','accessoryPrev','accessoryNext','accessorySource'];
 const els=Object.fromEntries(ids.map(id=>[id,new Element()]));
 Object.assign(els.accessorySort,{value:'name',children:['name','brand','price-asc','price-desc'].map(v=>new Option(v,v))});
 const manifest=JSON.parse(fs.readFileSync(path.join(root,'data',shop.dir,'manifest.json')));
 class Clock extends Date{static now(){return Date.parse(manifest.fetchedAt)+(stale?49:1)*3600000}}
 const events=[];
 const ctx=vm.createContext({console,Date:Clock,Intl,URL,URLSearchParams,Option,Response,Blob,DecompressionStream,AbortController,Uint8Array,crypto:webcrypto,setTimeout,clearTimeout,localStorage:{getItem:()=>null},CustomEvent:class{constructor(type,opts){this.type=type;this.detail=opts.detail}},location:{search:'',pathname:'/catalog-test'},document:{
  body:{dataset:{shop:shop.dir}},getElementById:id=>els[id],createElement:tag=>new Element(tag),createDocumentFragment:()=>new Element('fragment'),dispatchEvent:event=>events.push(event)
 },fetch:async(url)=>{if(fail)throw Error('simulated unavailable feed');const file=path.join(root,url.split('?')[0]);return new Response(fs.readFileSync(file),{status:200})}});
 vm.runInContext(policySource,ctx);if(shop.dir==='smartphonehoesjes')vm.runInContext(coreSource,ctx);vm.runInContext(catalogSource,ctx);
 await waitFor(()=>els.accessoryCatalog.children.length>0||els.catalogStatusMessage.textContent.includes('niet gelukt'));
 return {els,events};
}
function priceTexts(els){return els.accessoryCatalog.children.map(card=>card.children.find(c=>c.tagName==='p')?.textContent||'').map(s=>Number(s.match(/€\s*([\d.,]+)/)?.[1]?.replaceAll('.','').replace(',','.'))).filter(Number.isFinite)}
async function main(){
 for(const shop of Object.values(policy.shops)){
  if(shop.optional&&!fs.existsSync(path.join(root,'data',shop.dir,'manifest.json')))continue;
  const {els,events}=await makeCatalog(shop);
  assert(!els.catalogStatusMessage.textContent.includes('niet gelukt'),shop.dir+': '+els.catalogStatusMessage.textContent);
  assert(els.accessoryCatalog.children.length>0&&els.accessoryCatalog.children.length<=24,shop.dir);
  assert(!els.accessoryQuery.disabled,shop.dir);
  assert(els.accessoryType.options.length>1,shop.dir+' filter options');
  const first=els.accessoryCatalog.children[0];assert(first.children.find(c=>c.tagName==='a').href.startsWith('https://'),shop.dir);
  const manifest=JSON.parse(fs.readFileSync(path.join(root,'data',shop.dir,'manifest.json')));
  const rows=manifest.files.flatMap(f=>JSON.parse(require('node:zlib').gunzipSync(fs.readFileSync(path.join(root,'data',shop.dir,f.file)))));
  const byId=new Map(rows.map(r=>[r[4],r]));assert.equal(byId.size,manifest.count,shop.dir+' unique source products');
  const clean=s=>s.replace(/&apos;|&#39;|&#x27;/gi,"'");
  function verifyCards(){
   for(const card of els.accessoryCatalog.children.filter(c=>c.className==='card')){
    const links=card.children.filter(c=>c.tagName==='a');assert.equal(links.length,2,shop.dir+' both purchase and compare links');
    const id=new URL(links[1].href,'https://www.mijnkoophelder.nl').searchParams.get('product'),r=byId.get(id);
    assert(r,shop.dir+' product detail identity');assert.equal(card.children.find(c=>c.tagName==='h2').textContent,clean(r[0]));
    assert.equal(links[1].href,'/?product='+r[4]);assert.equal(links[0].rel,'sponsored nofollow noopener noreferrer');
    if(shop.network==='tradetracker')assert.equal(links[0].href,r[8]);else{const u=new URL(links[0].href);assert.equal(u.searchParams.get('p'),r[4]);assert.equal(u.searchParams.get('a'),shop.publisher);assert.equal(u.searchParams.get('m'),shop.merchant);}
    assert(!card.children.some(c=>/&apos;|&#39;|&#x27;/i.test(c.textContent)),shop.dir+' encoded product text');
   }
  }
  verifyCards();assert.equal(els.accessoryResults.textContent.split(' van ')[0],manifest.count.toLocaleString('nl-NL'));
  assert(els.accessoryType.options.every(o=>!/&apos;|&#39;|&#x27;/i.test(o.textContent)),shop.dir+' clean category filters');
  if(manifest.count>24){els.accessoryNext.onclick();verifyCards();assert(els.accessoryPage.textContent.startsWith('Pagina 2 van'));els.accessoryPrev.onclick();assert(els.accessoryPage.textContent.startsWith('Pagina 1 van'));}
  const entityRow=rows.find(r=>/&apos;|&#39;|&#x27;/i.test(r[0]));
  if(entityRow){els.accessoryQuery.value=clean(entityRow[0]);els.accessoryQuery.handlers.input();await new Promise(r=>setTimeout(r,400));assert(els.accessoryCatalog.children.some(c=>c.children.some(x=>x.tagName==='h2'&&x.textContent===clean(entityRow[0]))),shop.dir+' punctuation-normalized search');verifyCards();els.clearAccessoryFilters.onclick();}
  if(shop.dir==='smartphonehoesjes'){
   for(const model of ['galaxy s25','galaxy s25 fe']){
    els.deviceModel.value=model;els.deviceModel.handlers.input();await new Promise(r=>setTimeout(r,400));
    const cards=els.accessoryCatalog.children;
    assert(cards.length>0,model+' exact results available');
    for(const card of cards){
     const title=card.children.find(c=>c.tagName==='h2')?.textContent;
     assert(C.models(title).includes(model),model+' incompatible result: '+title);
     const url=new URL(card.children.find(c=>c.tagName==='a').href);
     assert.equal(url.searchParams.get('a'),'3124230');assert.equal(url.searchParams.get('m'),'8261');
    }
   }
   els.clearAccessoryFilters.onclick();
  }
  if(shop.dir==='coolblue'){
   // Check the actual feed if this specific model is still offered.
   const manifest=JSON.parse(fs.readFileSync(path.join(root,'data/coolblue/manifest.json')));
   const rows=manifest.files.flatMap(f=>JSON.parse(require('node:zlib').gunzipSync(fs.readFileSync(path.join(root,'data/coolblue',f.file)))));
   const tab=rows.find(r=>r[4]==='42335849100');
   if(tab){
    els.accessoryQuery.value=tab[0];els.accessoryQuery.handlers.input();await new Promise(r=>setTimeout(r,400));
    const card=els.accessoryCatalog.children.find(c=>c.children.some(x=>x.tagName==='h2'&&x.textContent===tab[0]));
    assert(card,'Galaxy Tab bundle exists in shop catalog');
    assert(card.children.some(x=>x.tagName==='span'&&x.textContent.startsWith('Tablets · ')),'Galaxy Tab classified as Tablets on shop page');
    const url=new URL(card.children.find(x=>x.tagName==='a').href);
    assert.equal(url.searchParams.get('a'),'3124230');assert.equal(url.searchParams.get('m'),'85161');
    els.clearAccessoryFilters.onclick();
   }
  }
  if(shop.dir==='bax'){
   const manifest=JSON.parse(fs.readFileSync(path.join(root,'data/bax/manifest.json')));
   const rows=manifest.files.flatMap(f=>JSON.parse(require('node:zlib').gunzipSync(fs.readFileSync(path.join(root,'data/bax',f.file)))));
   const holder=rows.find(r=>r[2]==='Tabletcomputers'&&r[0]==='AirTurn Manos tablet houder');
   if(holder){
    els.accessoryQuery.value=holder[0];els.accessoryQuery.handlers.input();await new Promise(r=>setTimeout(r,400));
    const card=els.accessoryCatalog.children.find(c=>c.children.some(x=>x.tagName==='h2'&&x.textContent===holder[0]));
    assert(card,'Bax tablet holder is still findable');
    assert(card.children.some(x=>x.tagName==='span'&&x.textContent.startsWith('Tabletaccessoires · ')),'Tablet holder must not be shown as tablet computer');
    assert.equal(card.children.find(x=>x.tagName==='a').href,holder[8]);
    els.clearAccessoryFilters.onclick();
   }
  }
  els.accessorySort.value='price-asc';els.accessorySort.handlers.change();await new Promise(r=>setTimeout(r,400));
  let prices=priceTexts(els);assert(prices.length>0,shop.dir+' prices');assert(prices.every((v,i)=>!i||prices[i-1]<=v),shop.dir+' ascending');
  els.accessorySort.value='price-desc';els.accessorySort.handlers.change();await new Promise(r=>setTimeout(r,400));
  prices=priceTexts(els);assert(prices.every((v,i)=>!i||prices[i-1]>=v),shop.dir+' descending');
  els.accessoryQuery.value='zzzzz-unlikely-catalog-test';els.accessoryQuery.handlers.input();await new Promise(r=>setTimeout(r,400));
  assert(els.accessoryResults.textContent.startsWith('0 van'),shop.dir+' no results');assert(events.some(e=>e.type==='koophelder:catalog-zoek'&&e.detail.resultaat==='geen-resultaat'),shop.dir);
  assert(!JSON.stringify(events).includes('zzzzz-unlikely'),shop.dir+' raw query must not reach hook');
  els.clearAccessoryFilters.onclick();assert(els.accessoryCatalog.children.length>0);
  verifyCards();
  console.log('Catalog runtime: '+shop.dir+' loaded, filtered, sorted and reset.');
 }
 const shop=policy.shops.acer;
 const {els:stale}=await makeCatalog(shop,false,true);
 assert(stale.accessorySort.options.filter(o=>o.value.startsWith('price-')).every(o=>o.disabled));assert(stale.accessoryCatalog.children.every(c=>c.children.some(p=>String(p.textContent).includes('Actuele prijs: zie winkel'))));
 const {els:failed}=await makeCatalog(shop,true);assert(failed.catalogStatusMessage.textContent.includes('niet gelukt'));assert(!failed.catalogRetry.hidden);assert(failed.accessoryQuery.disabled);assert.equal(failed.accessoryCatalog.children.length,0);
 console.log('Catalog runtime: stale price suppression, retry, failure and privacy-safe event hooks verified.');
}
main().catch(e=>{console.error(e);process.exitCode=1});
