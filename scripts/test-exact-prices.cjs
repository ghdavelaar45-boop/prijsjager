const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const html=fs.readFileSync('index.html','utf8'),script=html.match(/<script id="exactShopPrices">([\s\S]*?)<\/script>/)[1];
const document={createElement:tag=>({tag,children:[],dataset:{},append(...nodes){this.children.push(...nodes)},setAttribute(name,value){this[name]=value}})};const context={window:{},document,URL,Date,Map,Set,Intl,trackedShopUrl:url=>url,offersOf:p=>p.offers,euro:n=>n.toFixed(2)};vm.createContext(context);vm.runInContext(script,context);const api=context.window.KHExactPrices;
const stamp=new Date().toISOString();
function item(source,id,price,delivery=0){return {fullFeedSource:source,id,brand:'Acer',shop:source,priceFetchedAt:stamp,rawFeedPrice:price,price,deliveryCost:delivery,inStock:true,url:`https://www.awin1.com/pclick.php?p=${id}&a=3124230&m=${{coolblue:'85161',acer:'17133',lg:'104943',smartphonehoesjes:'8261',dutchplaza:'127667'}[source]}`};}
function data(members=[['coolblue','1'],['acer','2']]){return {schema:1,publisherId:'3124230',fetchedAt:stamp,groups:[{gtin:'04006381333931',brand:'acer',condition:'new',members}]};}
let items=[item('coolblue',1,99,4.95),item('acer',2,109,null)];assert.equal(api.attach(items,data()),1);assert.equal(items[0].offers.length,2);assert.equal(items[0].offers[0].rawFeedPrice,99);assert.equal(items[0].offers[1].rawFeedPrice,109);
assert.equal(api.values(items[0].offers[0]).total,103.95);assert.equal(api.values(items[0].offers[1]).total,null);assert.equal(api.values(items[0].offers[1],Date.now()+49*3600000).price,null);const rendered=JSON.stringify(api.table(items[0]));assert.ok(rendered.includes('Onbekend'));assert.ok(rendered.includes('103,95'));assert.ok(rendered.includes('3124230'));assert.ok(rendered.includes('04006381333931'));
items=[item('coolblue',1,99),item('acer',2,89),item('smartphonehoesjes',3,95)];assert.equal(api.attach(items,data([['coolblue','1'],['acer','2'],['smartphonehoesjes','3']])),1);assert.equal(api.ordered(items[0])[0].price,89);
items=[item('coolblue',1,99),{...item('acer',2,89),brand:'HP'}];assert.equal(api.attach(items,data()),0);
// Same EAN is not enough when merchant titles explicitly disagree on colour.
for(const [a,b,expected] of [
 ['Apple iPhone 16 128GB Groen','Apple iPhone 16 128GB Smartphone Blauw',0],
 ['Google Pixel 10a 128GB Zwart 5G','Google Pixel 10a 128GB White 5G',0],
 ['Neomounts Vloerstandaard voor Sonos ERA 300 Wit','Neomounts Speaker stand for Sonos Era 300 - 85 cm height Audio vloerstandaard Zwart',0],
 ['Garmin Fenix 8 Zwart 51mm','Garmin Fenix 8 51mm Smartwatch Grijs',0],
 ['Samsung Galaxy Watch 9 LTE Wit 40mm','Samsung Galaxy Watch9 40mm LTE Smartwatch Beige',0],
 ['Logitech MK470 Slim Draadloos Toetsenbord en Muis Grijs QWERTY','Logitech MK470 desktop zwart',0],
 ['Garmin Venu 4 Zilver/Paars 41 mm','Garmin Venu 4 (41mm) Smartwatch Grijs',0],
 ['Garmin Fenix 8 Zwart 51 mm','Garmin Fenix 8 51mm Black',1],
 ['Logitech MK470 Zwart QWERTY','Logitech MK470 Black',1],
 ['Samsung Watch Zilver/Groen 44mm','Samsung Watch Zilver',1],
 ['Laptop Grijs','Laptop (Grey)',1],
 ['Laptop Zwart 5G','Laptop Black 5G',1],
 ['Laptop Zwart','Laptop',1],
 ['Blue brand name Laptop','Laptop Zwart',1]
]){
 items=[{...item('coolblue',1,99),name:a},{...item('acer',2,89),name:b}];
 assert.equal(api.attach(items,data()),expected,a+' / '+b);
 if(!expected)assert(items.every(p=>!p.exactMatch));
}
items=[{...item('coolblue',1,99),name:'Laptop Groen'},{...item('acer',2,89),name:'Laptop'}, {...item('smartphonehoesjes',3,95),name:'Laptop Blauw'}];
assert.equal(api.attach(items,data([['coolblue','1'],['acer','2'],['smartphonehoesjes','3']])),0);
items=[item('coolblue',1,99),{...item('acer',2,89),priceFetchedAt:'2020-01-01'}];assert.equal(api.attach(items,data()),0);
items=[item('coolblue',1,99),{...item('acer',2,89),url:'https://evil.example/'}];assert.equal(api.attach(items,data()),0);
const yorcom={...item('yorcom',4,119),url:'https://www.yorcom.nl/shopping/?tt=4837_253916_518245_&r=https%3A%2F%2Fwww.yorcom.nl%2Fartikel%2Fmodel'};
items=[item('dutchplaza',5,105,null),yorcom];
const cross=data([['dutchplaza','5'],['yorcom','4']]);
assert.equal(api.attach(items,cross),1);
assert.equal(items[0].offers[1].url,yorcom.url);
assert.equal(api.values(items[0].offers[0]).total,null);
for(const url of [yorcom.url.replace('518245','999'),yorcom.url.replace('%2Fwww.yorcom.nl','%2Fevil.example'),yorcom.url+'&tt=wrong']){
 assert.equal(api.attach([item('dutchplaza',5,105),{...yorcom,url}],cross),0);
}
// Every officially configured LG offer must be eligible for the same strict
// exact-match checks; a foreign merchant or publisher must still be rejected.
const lg={...item('lg',6,119),brand:'LG',name:'LG Test model',shop:'LG'};
const cool={...item('coolblue',7,129),brand:'LG',name:'LG Test model',shop:'Coolblue'};
const expert={...item('expert',8,115),brand:'LG',name:'LG Test model',shop:'Expert.nl',url:'https://www.expert.nl/tt/?tt=5515_254727_518245_&r=https%3A%2F%2Fwww.expert.nl%2Fproduct%2Ftest'};
const lgData=data([['lg','6'],['coolblue','7'],['expert','8']]);lgData.groups[0].brand='lg';
assert.equal(api.attach([lg,cool,expert],lgData),1);
assert.deepEqual(Array.from(lg.offers,o=>o.shop),['LG','Coolblue','Expert.nl']);
for(const url of [lg.url.replace('104943','85161'),lg.url.replace('3124230','999'),lg.url.replace('p=6','p=9')])assert.equal(api.attach([{...lg,url},cool,expert],lgData),0);
assert.equal(api.values(lg.offers[0]).stockLabel,'Volgens feed op voorraad');
assert.equal(api.values({...lg.offers[0],inStock:false}).stockLabel,'Voorraad niet bevestigd');
assert.equal(api.values(lg.offers[0],Date.now()+49*3600000).stockLabel,'Geen actuele voorraadgegevens');
vm.runInContext(html.slice(html.indexOf('function shopLinks('),html.indexOf('\n',html.indexOf('function shopLinks('))),context);
const buttons=context.shopLinks({...lg,feedDescription:true,offers:[...lg.offers.map(o=>({...o})),{...expert,source:'expert',shop:'Verouderde test',priceFetchedAt:'2020-01-01',rawFeedPrice:99,price:99}]}).children.filter(e=>e.tag==='a');
assert(buttons.every(a=>a.rel==='sponsored nofollow noopener noreferrer'));
assert.equal(buttons.find(a=>a.dataset.shop==='Expert.nl').href,expert.url);
assert.equal(buttons.find(a=>a.dataset.shop==='Verouderde test').textContent,'↗ Bekijk bij Verouderde test');
assert.ok(html.includes('offer.rawFeedPrice:null'));assert.ok(!html.includes('offer.price=p.price;'));
// Mandatory surcharge verified on the exact Expert tablet; after expiry no false total.
const checkAt=Date.parse('2026-12-29T18:25:00+01:00');
const tablet={...expert,source:'expert',priceFetchedAt:new Date(checkAt).toISOString(),rawFeedPrice:188,deliveryCost:0,url:'https://www.expert.nl/tt/?tt=5515_254727_518245_&r=https%3A%2F%2Fwww.expert.nl%2Fsamsung-galaxy-tab-a11-8-7-inch-128gb-wifi-zilver-372658496'};
assert.equal(api.values(tablet,checkAt).fee,3.39);assert.equal(api.values(tablet,checkAt).total,191.39);
assert.equal(api.values({...tablet,priceFetchedAt:new Date(checkAt+48*3600000).toISOString()},checkAt+48*3600000).total,null);
assert.equal(api.values({...tablet,url:expert.url},checkAt).total,188);
console.log('Exact-price checks passed: LG, mixed networks, sponsored links, stale prices and stock, merchant identity, conflicting variants and three-shop matches.');

vm.runInContext(html.slice(html.indexOf('function catalogCardQuote('),html.indexOf('function updateActiveCatalogFilters(')),context);
const shop1={...item('coolblue',100,99,null),shop:'Coolblue',source:'coolblue'};
const shop2={...item('acer',101,105,4.95),shop:'Acer',source:'acer'};
const shop3={...item('lg',102,101,0),shop:'LG',source:'lg'};
const group={offers:[shop1,shop2,shop3]};
const quote=(p,shop,total)=>context.catalogCardQuote(p,shop,total);
assert.equal(quote(group,'',true).offer.shop,'LG');assert.equal(quote(group,'',true).values.total,101);
assert.equal(quote(group,'coolblue',true).values.total,null);
assert.equal(quote(group,'acer',true).values.total,109.95);
assert.equal(quote(group,'acer',false).values.price,105);
assert.equal(quote({offers:[{...shop3,priceFetchedAt:'2020-01-01'}]},'',true).values.total,null);
const sorted=[quote(group,'coolblue',true),quote(group,'acer',true),quote(group,'lg',true)].sort((a,b)=>context.catalogPriceOrder(a,b,'total'));
assert.deepEqual(sorted.map(q=>q.values.total),[101,109.95,null]);
assert.equal(context.catalogPriceOrder({values:{price:null}},{values:{price:10}},'desc'),1);
console.log('Catalog card total sorting: same retailer and price, known shipping only, stale prices and unknown totals last.');
