'use strict';
// Network notices and separately reviewed official retailer campaigns share one data file.
// Public retailer campaigns never imply an affiliate-network approval or provide voucher codes.
(()=>{
const shops={
 expert:{name:'Expert.nl',href:'/expert.html'},
 acer:{name:'Acer',href:'/acer.html',host:'www.acer.com'},
 smartphonehoesjes:{name:'Smartphonehoesjes.nl',href:'/accessoires.html',host:'www.smartphonehoesjes.nl'},
 coolblue:{name:'Coolblue',href:'/coolblue.html',host:'www.coolblue.nl'},
 hobo:{name:'Hobo.nl',href:'/hobo.html',host:'www.hobo.nl'},
 yorcom:{name:'Yorcom.nl',href:'/yorcom.html',host:'www.yorcom.nl'},
 dutchplaza:{name:'Dutch Plaza',href:'/?winkel=dutchplaza&pagina=producten',host:'www.dutch-plaza.nl'},
 mobielnl:{name:'Mobiel.nl',href:'/?winkel=mobielnl&pagina=producten',host:'www.mobiel.nl'},
 lg:{name:'LG',href:'/lg.html',host:'www.lg.com'},
 ep:{name:'EP.nl',href:'/ep.html',host:'www.ep.nl'},
 audioshop:{name:'Audioshop.nl',href:'/audioshop.html',host:'www.audioshop.nl'},
 bax:{name:'Bax Music',href:'/bax.html',host:'www.bax-shop.nl'}
};
const owned=x=>x&&Object.prototype.hasOwnProperty.call(shops,x.shop);
const textOK=x=>typeof x.title==='string'&&typeof x.detail==='string'&&x.title.length>=4&&x.title.length<=120&&x.detail.length>=4&&x.detail.length<=260;
function validDate(x){return typeof x==='string'&&/(?:Z|[+-]\d\d:\d\d)$/.test(x)&&Number.isFinite(Date.parse(x))}
// Exact product actions require a recent merchant verification; generic campaigns keep their own period.
const productOK=x=>x.productId===undefined||(typeof x.productId==='string'&&/^\d{10,16}$/.test(x.productId)&&validDate(x.checkedAt));
const productCurrent=(x,now)=>x.productId===undefined||(Date.parse(x.checkedAt)<=now&&now-Date.parse(x.checkedAt)<48*3600000);
const actionHref=x=>x.productId!==undefined&&productOK(x)?'/?product='+x.productId:shops[x.shop].href;
function valid(x){
 if(!owned(x)||x.approved!==true||!['awin','tradetracker'].includes(x.source)||!textOK(x)||!validDate(x.startAt)||!validDate(x.endAt)||!productOK(x))return false;
 const a=Date.parse(x.startAt),b=Date.parse(x.endAt);
 return a<b&&b-a<=100*24*3600000&&(x.code===undefined||typeof x.code==='string'&&/^[A-Z0-9_-]{1,30}$/.test(x.code));
}
function validPublic(x){
 if(!owned(x)||!shops[x.shop].host||x.source!=='merchant'||x.reviewed!==true||x.code!==undefined||!textOK(x)||!validDate(x.checkedAt)||!validDate(x.endAt)||!productOK(x))return false;
 try{
  const u=new URL(x.sourceUrl),a=Date.parse(x.checkedAt),b=Date.parse(x.endAt);
  return u.protocol==='https:'&&u.hostname===shops[x.shop].host&&!u.username&&!u.password&&!u.port&&!u.search&&!u.hash&&a<b&&b-a<=60*24*3600000;
 }catch{return false}
}
function selectSales(data,now){
 const sales=data&&data.publicSales;
 if(!Array.isArray(sales)||sales.length>22)return [];
 const seen=new Set();
 return sales.filter(x=>{
  if(!owned(x)||x.shop==='expert'||seen.has(x.shop)||!validDate(x.checkedAt)||!(Date.parse(x.checkedAt)<=now&&now-Date.parse(x.checkedAt)<48*3600000)||x.endAt!==undefined||x.code!==undefined)return false;
  if(!validPublic({...x,endAt:new Date(Date.parse(x.checkedAt)+48*3600000).toISOString()}))return false;
  seen.add(x.shop);return true;
 });
}
function selectOffers(data,now){
 if(!data||data.schema!==1||!Array.isArray(data.promotions)||data.promotions.length>100||!data.promotions.every(valid))throw Error('Ongeldige actiegegevens');
 const publicOffers=data.publicOffers===undefined?[]:data.publicOffers;
 if(!Array.isArray(publicOffers)||publicOffers.length>100||!publicOffers.every(validPublic))throw Error('Ongeldige winkelacties');
 const promotions=data.promotions.filter(x=>x.shop!=='expert'||(x.source==='tradetracker'&&!x.code));
 const active=promotions.filter(x=>Date.parse(x.startAt)<=now&&now<Date.parse(x.endAt)&&productCurrent(x,now));
 // Keep approved network campaigns first, then rotate by end of verified public offer.
 active.sort((a,b)=>Date.parse(a.endAt)-Date.parse(b.endAt));
 active.push(...publicOffers.filter(x=>Date.parse(x.checkedAt)<=now&&now<Date.parse(x.endAt)&&productCurrent(x,now)).sort((a,b)=>Date.parse(a.endAt)-Date.parse(b.endAt)));
 const upcoming=promotions.filter(x=>now<Date.parse(x.startAt)&&productCurrent(x,now)).sort((a,b)=>Date.parse(a.startAt)-Date.parse(b.startAt));
 return {active,upcoming};
}
const dropHref=x=>actionHref({shop:x.shop,productId:x.id,checkedAt:x.checkedAt});
function selectDrops(data,now){
 if(!data||data.schema!==1||!Array.isArray(data.drops)||data.drops.length>Object.keys(shops).length*3)return [];
 const seen=new Set(),counts={};
 return data.drops.filter(x=>{
  if(!owned(x)||typeof x.id!=='string'||!/^\d{10,16}$/.test(x.id)||!Number.isSafeInteger(Number(x.id))||typeof x.title!=='string'||x.title.length<1||x.title.length>250||!validDate(x.referenceAt)||!validDate(x.checkedAt))return false;
  const a=Date.parse(x.referenceAt),b=Date.parse(x.checkedAt),key=x.shop+':'+x.id;
  if(seen.has(key)||(counts[x.shop]||0)>=3||!(a<b&&b<=now&&now-b<48*3600000&&now-a<=7*86400000))return false;
  if(!Number.isSafeInteger(x.previousCents)||!Number.isSafeInteger(x.currentCents)||x.previousCents>100000000||x.currentCents<=0||x.previousCents-x.currentCents<100||(x.previousCents-x.currentCents)*100<x.previousCents*2)return false;
  seen.add(key);counts[x.shop]=(counts[x.shop]||0)+1;return true;
 });
}
// Canonical eligibility shared by the homepage, shop banners and action overview.
function selectBanners(data,now,shop=''){
 const {active}=selectOffers(data,now),sales=selectSales(data,now);
 return [...active,...sales].filter(x=>!shop||x.shop===shop);
}
const policy=Object.freeze({shops,valid,validPublic,selectOffers,selectDrops,selectSales,selectBanners,actionHref,dropHref});
if(typeof module==='object'&&module.exports){module.exports=policy;return}
let actionRequest;
const loadData=()=>actionRequest||(actionRequest=fetch('/data/acties.json',{cache:'no-store'}).then(r=>{if(!r.ok)throw Error('Actiebestand niet bereikbaar');return r.json()}));
globalThis.KHOfferPolicy=Object.freeze({...policy,loadData});
const status=document.getElementById('actieStatus'),list=document.getElementById('actieLijst');
if(!status||!list)return;
const el=(tag,text,cls)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;if(cls)n.className=cls;return n};
const fmt=date=>new Intl.DateTimeFormat('nl-NL',{timeZone:'Europe/Amsterdam',day:'2-digit',month:'2-digit',year:'numeric',hour:'2-digit',minute:'2-digit'}).format(new Date(date));
const fmtDay=date=>new Intl.DateTimeFormat('nl-NL',{timeZone:'Europe/Amsterdam',day:'2-digit',month:'2-digit',year:'numeric'}).format(new Date(date));
function cardFor(offer,group){
 const shop=shops[offer.shop],card=el('article',undefined,'deal'),pub=offer.source==='merchant';
 card.append(el('span',group,'state'),el('h3',offer.title),el('p',offer.detail));
 const period=pub?'Geldig t/m '+fmtDay(Date.parse(offer.endAt)-1):'Geldig: '+fmt(offer.startAt)+' t/m '+fmt(Date.parse(offer.endAt)-60000)+' (Nederlandse tijd)';
 card.append(el('p',period,'period'));
 if(group==='Actief'&&offer.code)card.append(el('p','Kortingscode: '+offer.code,'code'));
 card.append(el('p',pub?'Bron: officiële winkelwebsite · gecontroleerd '+fmtDay(offer.checkedAt):'Bron: officiële '+(offer.source==='awin'?'Awin':'TradeTracker')+'-melding','source'));
 const a=el('a',offer.productId?'Bekijk dit product bij '+shop.name:'Bekijk assortiment bij '+shop.name,'button');a.href=actionHref(offer);card.append(a);return card;
}
function saleCard(x){
 const shop=shops[x.shop],card=el('article',undefined,'deal');
 card.append(el('span','Wisselende sale','state'),el('h3',x.title),el('p',x.detail),el('p','Geen vaste einddatum bekend.','period'),el('p','Bron: officiële winkelwebsite · gecontroleerd '+fmtDay(x.checkedAt),'source'));
 const a=el('a','Bekijk assortiment bij '+shop.name,'button');a.href=shop.href;card.append(a);return card;
}
function dropCard(x){
 const shop=shops[x.shop],card=el('article',undefined,'deal');
 const euro=c=>new Intl.NumberFormat('nl-NL',{style:'currency',currency:'EUR'}).format(c/100);
 card.append(el('span','Gemeten prijsdaling','state'),el('h3',x.title),el('p',euro(x.currentCents)+' · eerder gemeten '+euro(x.previousCents)+' op '+fmtDay(x.referenceAt)),el('p','€ '+((x.previousCents-x.currentCents)/100).toLocaleString('nl-NL',{minimumFractionDigits:2,maximumFractionDigits:2})+' lager dan onze vorige referentiemeting. Geen officiële kortingsclaim.','muted'),el('p','Bron: officiële productfeed · gemeten '+fmt(x.checkedAt)+' · exclusief eventuele verzendkosten','source'));
 const a=el('a','Bekijk dit product bij '+shop.name,'button');a.href=dropHref(x);card.append(a);return card;
}
function render(data,dropData){
 const {active,upcoming}=selectOffers(data,Date.now()),drops=selectDrops(dropData,Date.now()),sales=selectSales(data,Date.now());
 list.replaceChildren();
 if(list.hasAttribute('data-product-actions')){
  if(!active.length&&!drops.length&&!sales.length)list.append(el('p','Momenteel zijn er geen bevestigde actieve kortingen.','muted'));
  for(const offer of active)list.append(cardFor(offer,'Actief'));
  for(const sale of sales)list.append(saleCard(sale));
  for(const drop of drops)list.append(dropCard(drop));
  if(upcoming.length){
   const details=el('details',undefined,'upcomingActions');
   details.append(el('summary',upcoming.length+' aangekondigde acties bekijken'));
   for(const offer of upcoming)details.append(cardFor(offer,'Binnenkort'));
   list.append(details);
  }
  status.textContent=active.length+' actuele '+(active.length===1?'actie':'acties')+' · '+upcoming.length+' aangekondigd · '+sales.length+' wisselende sale · '+(dropData?drops.length:'nog niet beschikbare')+' gemeten prijsdalingen. Controleer altijd de winkelvoorwaarden.';
  return;
 }
 if(!active.length&&!upcoming.length&&!drops.length&&!sales.length)list.append(el('p','Momenteel geen gecontroleerde acties met een bekende einddatum.','muted'));
 const without=[];
 const ordered=Object.entries(shops).sort((a,b)=>a[1].name.localeCompare(b[1].name,'nl'));
 for(const [key,shop] of ordered){
  const current=active.filter(x=>x.shop===key),soon=upcoming.filter(x=>x.shop===key),lower=drops.filter(x=>x.shop===key),sale=sales.filter(x=>x.shop===key);
  if(!current.length&&!soon.length&&!lower.length&&!sale.length){without.push(shop);continue}
  const section=el('section',undefined,'shop');section.append(el('h2',shop.name));
  for(const offer of current)section.append(cardFor(offer,'Actief'));
  for(const offer of soon)section.append(cardFor(offer,'Binnenkort'));
  for(const offer of sale)section.append(saleCard(offer));
  for(const drop of lower)section.append(dropCard(drop));
  list.append(section);
 }
 if(without.length){
  const section=el('section',undefined,'shop kh-no-current-offers');
  section.append(el('h2','Overige aangesloten winkels'),el('p','Voor deze winkels is nu geen geverifieerde actie of gemeten prijsdaling opgenomen. Bekijk het assortiment.','muted'));
  const links=el('div',undefined,'kh-other-shops');
  for(const shop of without){const a=el('a',shop.name,'plain');a.href=shop.href;links.append(a)}
  section.append(links);list.append(section);
 }
 status.textContent=active.length+' actuele '+(active.length===1?'actie':'acties')+' · '+upcoming.length+' aangekondigd · '+sales.length+' wisselende sale · '+(dropData?drops.length:'nog niet beschikbare')+' gemeten prijsdalingen. Verlopen acties worden automatisch verborgen.';
}
(async()=>{try{
 const data=await loadData();
 let dropData=null;
 try{const r=await fetch('/data/prijsdalingen.json',{cache:'no-store'});if(r.ok)dropData=await r.json()}catch{}
 render(data,dropData);
 setInterval(()=>render(data,dropData),60000);
 document.addEventListener('visibilitychange',()=>render(data,dropData));
}catch{status.textContent='Acties zijn tijdelijk niet beschikbaar. Raadpleeg de winkels voor actuele voorwaarden.';list.replaceChildren();}})();
})();
