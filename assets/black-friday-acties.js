'use strict';
// Network notices and separately reviewed official retailer campaigns share one data file.
// Public retailer campaigns never imply an affiliate-network approval or provide voucher codes.
(()=>{
const shops={
 expert:{name:'Expert.nl',href:'/expert.html'},
 acer:{name:'Acer',href:'/acer.html'},
 smartphonehoesjes:{name:'Smartphonehoesjes.nl',href:'/accessoires.html'},
 coolblue:{name:'Coolblue',href:'/coolblue.html',host:'www.coolblue.nl'},
 hobo:{name:'Hobo.nl',href:'/hobo.html'},
 yorcom:{name:'Yorcom.nl',href:'/yorcom.html',host:'www.yorcom.nl'},
 dutchplaza:{name:'Dutch Plaza',href:'/?winkel=dutchplaza&pagina=producten'},
 mobielnl:{name:'Mobiel.nl',href:'/?winkel=mobielnl&pagina=producten',host:'www.mobiel.nl'},
 lg:{name:'LG',href:'/lg.html',host:'www.lg.com'},
 ep:{name:'EP.nl',href:'/ep.html',host:'www.ep.nl'},
 bax:{name:'Bax Music',href:'/bax.html',host:'www.bax-shop.nl'}
};
const owned=x=>x&&Object.prototype.hasOwnProperty.call(shops,x.shop);
const textOK=x=>typeof x.title==='string'&&typeof x.detail==='string'&&x.title.length>=4&&x.title.length<=120&&x.detail.length>=4&&x.detail.length<=260;
function validDate(x){return typeof x==='string'&&/(?:Z|[+-]\d\d:\d\d)$/.test(x)&&Number.isFinite(Date.parse(x))}
function valid(x){
 if(!owned(x)||x.approved!==true||!['awin','tradetracker'].includes(x.source)||!textOK(x)||!validDate(x.startAt)||!validDate(x.endAt))return false;
 const a=Date.parse(x.startAt),b=Date.parse(x.endAt);
 return a<b&&b-a<=100*24*3600000&&(x.code===undefined||typeof x.code==='string'&&/^[A-Z0-9_-]{1,30}$/.test(x.code));
}
function validPublic(x){
 if(!owned(x)||!shops[x.shop].host||x.source!=='merchant'||x.reviewed!==true||x.code!==undefined||!textOK(x)||!validDate(x.checkedAt)||!validDate(x.endAt))return false;
 try{
  const u=new URL(x.sourceUrl),a=Date.parse(x.checkedAt),b=Date.parse(x.endAt);
  return u.protocol==='https:'&&u.hostname===shops[x.shop].host&&!u.username&&!u.password&&!u.port&&!u.search&&!u.hash&&a<b&&b-a<=60*24*3600000;
 }catch{return false}
}
function selectOffers(data,now){
 if(!data||data.schema!==1||!Array.isArray(data.promotions)||data.promotions.length>100||!data.promotions.every(valid))throw Error('Ongeldige actiegegevens');
 const publicOffers=data.publicOffers===undefined?[]:data.publicOffers;
 if(!Array.isArray(publicOffers)||publicOffers.length>100||!publicOffers.every(validPublic))throw Error('Ongeldige winkelacties');
 const promotions=data.promotions.filter(x=>x.shop!=='expert'||(x.source==='tradetracker'&&!x.code));
 const active=promotions.filter(x=>Date.parse(x.startAt)<=now&&now<Date.parse(x.endAt));
 // Keep approved network campaigns first, then rotate by end of verified public offer.
 active.sort((a,b)=>Date.parse(a.endAt)-Date.parse(b.endAt));
 active.push(...publicOffers.filter(x=>Date.parse(x.checkedAt)<=now&&now<Date.parse(x.endAt)).sort((a,b)=>Date.parse(a.endAt)-Date.parse(b.endAt)));
 const upcoming=promotions.filter(x=>now<Date.parse(x.startAt)).sort((a,b)=>Date.parse(a.startAt)-Date.parse(b.startAt));
 return {active,upcoming};
}
if(typeof module==='object'&&module.exports){module.exports={shops,valid,validPublic,selectOffers};return}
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
 const a=el('a','Bekijk assortiment bij '+shop.name,'button');a.href=shop.href;card.append(a);return card;
}
function render(data){
 const {active,upcoming}=selectOffers(data,Date.now());
 list.replaceChildren();
 if(list.hasAttribute('data-product-actions')){
  if(!active.length)list.append(el('p','Momenteel zijn er geen bevestigde actieve kortingen.','muted'));
  for(const offer of active)list.append(cardFor(offer,'Actief'));
  if(upcoming.length){
   const details=el('details',undefined,'upcomingActions');
   details.append(el('summary',upcoming.length+' aangekondigde acties bekijken'));
   for(const offer of upcoming)details.append(cardFor(offer,'Binnenkort'));
   list.append(details);
  }
  status.textContent=active.length+' actuele '+(active.length===1?'actie':'acties')+' · '+upcoming.length+' aangekondigd. Controleer altijd de winkelvoorwaarden.';
  return;
 }
 if(!active.length&&!upcoming.length)list.append(el('p','Momenteel geen gecontroleerde acties met een bekende einddatum.','muted'));
 const without=[];
 const ordered=Object.entries(shops).sort((a,b)=>a[1].name.localeCompare(b[1].name,'nl'));
 for(const [key,shop] of ordered){
  const current=active.filter(x=>x.shop===key),soon=upcoming.filter(x=>x.shop===key);
  if(!current.length&&!soon.length){without.push(shop);continue}
  const section=el('section',undefined,'shop');section.append(el('h2',shop.name));
  for(const offer of current)section.append(cardFor(offer,'Actief'));
  for(const offer of soon)section.append(cardFor(offer,'Binnenkort'));
  list.append(section);
 }
 if(without.length){
  const section=el('section',undefined,'shop kh-no-current-offers');
  section.append(el('h2','Overige aangesloten winkels'),el('p','Voor deze winkels hebben we nog geen gecontroleerde, geldige actie opgenomen. Bekijk het assortiment.','muted'));
  const links=el('div',undefined,'kh-other-shops');
  for(const shop of without){const a=el('a',shop.name,'plain');a.href=shop.href;links.append(a)}
  section.append(links);list.append(section);
 }
 status.textContent=active.length+' actuele '+(active.length===1?'actie':'acties')+' · '+upcoming.length+' aangekondigd. Verlopen acties worden automatisch verborgen.';
}
(async()=>{try{
 const res=await fetch('/data/acties.json',{cache:'no-store'});if(!res.ok)throw Error('Actiebestand niet bereikbaar');
 const data=await res.json();render(data);
 setInterval(()=>render(data),60000);
 document.addEventListener('visibilitychange',()=>render(data));
}catch{status.textContent='Acties zijn tijdelijk niet beschikbaar. Raadpleeg de winkels voor actuele voorwaarden.';list.replaceChildren();}})();
})();
