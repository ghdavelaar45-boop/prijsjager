'use strict';
// Compacte presentatie; de gedeelde actieregels bepalen welke aanbiedingen zichtbaar zijn.
(function(root){
const policy=typeof module==='object'&&module.exports?require('./black-friday-acties.js'):root.KHOfferPolicy;
if(typeof module==='object'&&module.exports){module.exports=policy;return;}
if(!policy)return;
const {shops,selectBanners,actionHref,loadData}=policy;
const locationKey=document.body.dataset.shop||'';
if(locationKey&&!Object.prototype.hasOwnProperty.call(shops,locationKey))return;
const host=locationKey?document.getElementById('catalog'):document.getElementById('homeContent');
if(!host)return;
let data=null;
const style=document.createElement('style');
style.textContent='.khDeals{margin:22px 0;padding:18px 20px;border:1px solid #cbdcf1;border-radius:16px;background:#fff;box-shadow:0 4px 15px rgba(18,49,92,.05)}.khDeals h2{margin:4px 0 8px;color:#123c7c;font-size:clamp(20px,3vw,27px)}.khDeals .khDealIntro{color:#52627b;font-size:13px;line-height:1.6;margin:0 0 12px}.khDealGrid{display:grid;grid-template-columns:repeat(auto-fit,minmax(230px,1fr));gap:12px}.khDeal{border:1px solid #d7e3f2;border-radius:12px;padding:14px;background:#f9fbff;display:flex;flex-direction:column;gap:8px}.khDeal b{color:#183b72}.khDeal p{font-size:13px;line-height:1.55;margin:0}.khDeal .khDealDate{font-weight:700;font-size:12px;color:#385b82}.khDeal a{font-size:13px;font-weight:700;color:#144b96;margin-top:auto}.khDeals .khDealFine{font-size:12px;line-height:1.5;color:#536781;margin:12px 0 0}';
document.head.append(style);
function render(){
 const eligible=data?selectBanners(data,Date.now(),locationKey):[];
 let section=document.getElementById('kh-acties');
 if(!eligible.length){if(section)section.remove();return;}
 if(!section){section=document.createElement('section');section.id='kh-acties';section.className='khDeals';section.setAttribute('aria-label','Actuele winkelacties');if(locationKey)host.insertBefore(section,document.getElementById('catalogStatus')||host.firstChild);else {const strip=host.querySelector('.qualityStrip');if(strip)strip.insertAdjacentElement('afterend',section);else host.prepend(section);}}
 section.replaceChildren();
 const heading=document.createElement('h2');heading.textContent='Actuele winkelacties';section.append(heading);
 const intro=document.createElement('p');intro.className='khDealIntro';intro.textContent='Gecontroleerde winkelacties binnen hun geldige periode. Verlopen acties verdwijnen automatisch.';section.append(intro);
 const grid=document.createElement('div');grid.className='khDealGrid';section.append(grid);
 for(const p of eligible){const card=document.createElement('article');card.className='khDeal';card.dataset.actionKey=p.id||'sale:'+p.shop;const title=document.createElement('b');title.textContent=p.title;card.append(title);const detail=document.createElement('p');detail.textContent=p.detail;card.append(detail);
 if(p.code){const code=document.createElement('p');code.textContent='Kortingscode: '+p.code;card.append(code);}
 const date=document.createElement('p');date.className='khDealDate';date.textContent=p.endAt?'Geldig tot '+new Date(p.endAt).toLocaleString('nl-NL',{timeZone:'Europe/Amsterdam',day:'numeric',month:'long',year:'numeric',hour:'2-digit',minute:'2-digit'}):'Wisselende sale · geen vaste einddatum';card.append(date);
 const link=document.createElement('a');link.href=actionHref(p);link.textContent=p.productId?'Bekijk dit product bij '+shops[p.shop].name+' →':'Bekijk '+shops[p.shop].name+'-producten →';card.append(link);grid.append(card);}
 const note=document.createElement('p');note.className='khDealFine';note.textContent='Acties gelden alleen voor deelnemende artikelen en volgens winkelvoorwaarden. Kortingen, prijzen en voorraad kunnen veranderen. Controleer de aanbieding en definitieve prijs altijd bij de winkel.';section.append(note);if(!locationKey){const all=document.createElement('a');all.href='/black-friday.html';all.textContent='Bekijk alle aanbiedingen en gemeten prijsdalingen →';all.className='khDealFine';section.append(all);}
}
loadData().then(result=>{data=result;render();setInterval(()=>{try{render()}catch{document.getElementById('kh-acties')?.remove()}},60*1000);document.addEventListener('visibilitychange',()=>{try{render()}catch{document.getElementById('kh-acties')?.remove()}});}).catch(()=>document.getElementById('kh-acties')?.remove());
})(globalThis);
