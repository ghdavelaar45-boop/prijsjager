'use strict';
(()=>{
const $=id=>document.getElementById(id), size=24;
const status=$('catalogStatusMessage'), retry=$('catalogRetry'), grid=$('accessoryCatalog');
const policy=globalThis.KHCatalogShops, config=policy?.shops[document.body.dataset.shop||'smartphonehoesjes'];
if(!config){status.textContent='Het assortiment is tijdelijk niet beschikbaar.';return;}
const {dir}=config,shop=config.name,products=dir!=='smartphonehoesjes';
const phoneRules=!products?globalThis.KHPast:null;
const controls=['accessoryQuery','accessoryType','accessoryBrand','deviceBrand','deviceModel','accessorySort'];
const norm=s=>String(s).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
// Some official feeds escape apostrophes. Decode only that punctuation for
// text display/search; never interpret feed text as HTML or alter link IDs.
const cleanCatalogText=s=>s.replace(/&apos;|&#39;|&#x27;/gi,"'");
const typeNames={'Phone Cover':'Telefoonhoesjes','Phone Screenprotector':'Screenprotectors telefoon','Phone - Camera Protector':'Camerabescherming','Smartwatch Strap':'Smartwatchbandjes','Smartwatch Cover':'Smartwatchhoesjes','Tablet Cover':'Tablethoesjes','Tablet Screenprotector':'Screenprotectors tablet','Ereader Cover':'E-readerhoesjes','Audio Headphone Cases':'Hoesjes oordopjes','Laptop sleeves':'Laptopsleeves','CC - Cable':'Kabels','CC - Charger':'Opladers','Phone Button':'Telefoongrips'};
const devices=['LG','Acer','Samsung','Apple','Google','Xiaomi','Motorola','OnePlus','Huawei','Honor','Oppo','Sony','Nokia','Nothing','Realme','Fairphone','Garmin','Fitbit','Kobo','Amazon','Lenovo','Asus','Nintendo'];
const devicePatterns=devices.map(d=>[d,new RegExp('\\b'+d+'\\b','i')]);
let all=[],filtered=[],page=1,manifest=null,timer,ready=false,lastModelDevice=null;
const euro=n=>new Intl.NumberFormat('nl-NL',{style:'currency',currency:'EUR'}).format(n);
const fresh=()=>{const age=Date.now()-Date.parse(manifest?.fetchedAt);return Number.isFinite(age)&&age>=-300000&&age<=48*3600000};
function types(s){return ({Accessories:'Accessoires',Notebooks:'Laptops',Monitors:'Monitoren',Desktops:'Desktopcomputers',Projectors:'Projectoren'}[s])||typeNames[s]||s.replace(/^CC\s*-\s*/,'').replace(/\bPhone\b/g,'Telefoon').replace(/\bTablet\b/g,'Tablet').replace(/\bSmartwatch\b/g,'Smartwatch')||'Overige accessoires'}
function modelNames(name){return [...new Set((name.match(/(?:Galaxy\s+(?:Tab\s+)?[A-Z]\d+[A-Za-z0-9]*(?:\s+(?:Ultra|Plus|FE|Lite|Pro))?|iPhone\s+\d+[a-z]?(?:\s+Pro\s+Max|\s+Pro|\s+Plus|\s+mini)?|Pixel\s+\d+[a-z]?(?:\s+Pro\s+XL|\s+Pro)?|(?:iPad|MacBook|Apple Watch|Redmi|Poco|OnePlus|Moto|Xperia|Find|Reno)\s+[A-Za-z0-9]+(?:\s+(?:Pro|Plus|Air|Ultra|Lite))?)/gi)||[]))]}
function criteria(){
 return {query:norm($('accessoryQuery').value).split(' ').filter(Boolean),
 model:norm($('deviceModel').value).split(' ').filter(Boolean),exactModel:phoneRules?.exactPhoneQuery($('deviceModel').value)||null,type:$('accessoryType').value,
 brand:$('accessoryBrand').value,device:$('deviceBrand').value,sort:$('accessorySort').value};
}
function options(id,values,placeholder){
 const el=$(id),selected=el.value;
 el.replaceChildren(new Option(placeholder,''));
 for(const [name,count] of [...values].sort((a,b)=>a[0].localeCompare(b[0],'nl')))el.append(new Option(name+' ('+count.toLocaleString('nl-NL')+')',name));
 if([...el.options].some(o=>o.value===selected))el.value=selected;
}
function count(map,key){if(key)map.set(key,(map.get(key)||0)+1)}
function filterAndFacets(c){
 const tc=new Map(),bc=new Map(),dc=new Map(),result=[];
 for(const p of all){
  if(!c.query.every(t=>p.search.includes(t))||(c.exactModel?!p.exactPhoneModels.includes(c.exactModel):!c.model.every(t=>p.search.includes(t))))continue;
  const t=!c.type||p.type===c.type,b=!c.brand||p.brand===c.brand,d=!c.device||p.devices.includes(c.device);
  if(b&&d)count(tc,p.type);
  if(t&&d)count(bc,p.brand);
  if(t&&b)for(const v of p.devices)count(dc,v);
  if(t&&b&&d)result.push(p);
 }
 for(const [map,selected] of [[tc,c.type],[bc,c.brand],[dc,c.device]])if(selected&&!map.has(selected))map.set(selected,0);
 options('accessoryType',tc,'Alle soorten');options('accessoryBrand',bc,'Alle merken');options('deviceBrand',dc,'Alle apparaatmerken');
 if(lastModelDevice!==c.device){
  const models=new Set();for(const p of all)if(!c.device||p.devices.includes(c.device))for(const m of p.models)models.add(m);
  $('deviceModels').replaceChildren(...[...models].sort((a,b)=>a.localeCompare(b,'nl')).map(m=>new Option(m,m)));
  lastModelDevice=c.device;
 }
 const advanced=[c.brand,c.device,c.model.length].filter(Boolean).length;
 $('filterSummary').textContent=advanced?'Meer filters ('+advanced+' actief)':'Meer filters';
 const note=$('exactModelNote');if(note){note.hidden=!c.model.length;note.textContent=c.exactModel?'Exacte toestelnaam in winkeltitel: '+c.exactModel+'. Controleer vóór aankoop de compatibiliteit bij de winkel.':'Vrije modelzoekterm; dit is geen bevestiging van passendheid. Kies zo mogelijk de volledige modelnaam.';}
 return result;
}
function sortProducts(c){
 const priceSort=fresh()&&(c.sort==='price-asc'||c.sort==='price-desc');
 filtered.sort((a,b)=>{
  if(priceSort){
   const pa=Number.isFinite(a.price),pb=Number.isFinite(b.price);
   if(pa!==pb)return pa?-1:1;
   if(pa&&pb&&a.price!==b.price)return c.sort==='price-asc'?a.price-b.price:b.price-a.price;
  }
  return (c.sort==='brand'?a.brand.localeCompare(b.brand,'nl'):0)||a.name.localeCompare(b.name,'nl');
 });
}
function ownVisit(){try{return localStorage.getItem('koophelder-eigen-bezoek-v1')==='1'}catch{return false}}
/* Integration hooks only: no new analytics provider, storage or network request.
   Existing affiliate redirects still register outbound clicks with their networks. */
function catalogEvent(name,detail){
 if(!ownVisit())document.dispatchEvent(new CustomEvent('koophelder:'+name,{detail:{shop:dir,...detail}}));
}
function text(tag,value,cls){const el=document.createElement(tag);el.textContent=value;if(cls)el.className=cls;return el}
function render(){const pages=Math.max(1,Math.ceil(filtered.length/size));page=Math.max(1,Math.min(page,pages));const from=(page-1)*size,shown=filtered.slice(from,from+size),frag=document.createDocumentFragment();for(const p of shown){const card=document.createElement('article');card.className='card';{const image=document.createElement('img');image.src=p.image||'/assets/productfoto-ontbreekt.svg';image.alt=p.image?p.name:'Geen productfoto beschikbaar';image.loading='lazy';image.width=260;image.height=180;image.addEventListener('error',()=>{image.src='/assets/productfoto-ontbreekt.svg';image.alt='Geen productfoto beschikbaar'},{once:true});card.append(image)}card.append(text('span',p.type+' · '+p.brand,'tag'),text('h2',p.name),text('p',fresh()&&Number.isFinite(p.price)?euro(p.price)+(p.delivery!==null?' · '+(p.delivery===0?'geen bezorgkosten volgens feed':euro(p.delivery)+' bezorgkosten'):' · bezorgkosten: zie winkel'):'Actuele prijs: zie winkel'),text('p',fresh()?(p.inStock?'Volgens feed op voorraad':'Voorraad niet bevestigd'):'Geen actuele voorraadgegevens; controleer de winkel'));const link=text('a','Bekijk bij '+shop+' ↗','button primary');link.href=policy.productLink({...p,type:p.sourceType},config,norm);link.addEventListener('click',()=>catalogEvent('catalog-winkelklik',{type:p.type}));link.target='_blank';link.rel='sponsored nofollow noopener noreferrer';card.append(link);const details=text('a','Productdetails','button');details.href='/?product='+p.id;details.style.textAlign='center';details.style.fontSize='13px';details.style.textDecoration='none';details.setAttribute('aria-label','Productdetails en vergelijken: '+p.name);card.append(details);frag.append(card)}if(!shown.length)frag.append(text('p','Geen '+(products?'producten':'accessoires')+' gevonden. Probeer een kortere zoekterm of wis een filter.','empty'));$('accessoryCatalog').replaceChildren(frag);$('accessoryResults').textContent=filtered.length.toLocaleString('nl-NL')+' van '+all.length.toLocaleString('nl-NL')+' artikelen'+(shown.length?' · '+(from+1)+'–'+(from+shown.length)+' getoond':'');$('accessoryPage').textContent='Pagina '+page+' van '+pages;$('accessoryPrev').disabled=page<=1;$('accessoryNext').disabled=page>=pages;}
function apply(measure=false){
 if(!ready)return;
 page=1;const c=criteria();filtered=filterAndFacets(c);sortProducts(c);render();
 if(measure&&(c.query.length||c.model.length||c.type||c.brand||c.device))catalogEvent('catalog-zoek',{type:c.type||'alle',resultaat:filtered.length?'gevonden':'geen-resultaat'});
}
function controlsEnabled(enabled){for(const id of [...controls,'clearAccessoryFilters'])$(id).disabled=!enabled;
 if(enabled&&!fresh())for(const o of $('accessorySort').options)if(o.value.startsWith('price-'))o.disabled=true;
}
function setStatus(message,error=false){
 status.textContent=message;retry.hidden=!error;retry.setAttribute('href',location.pathname+location.search);
}

for(const id of controls)$(id).addEventListener(id==='accessoryQuery'||id==='deviceModel'?'input':'change',()=>{clearTimeout(timer);timer=setTimeout(()=>apply(true),200)});
$('clearAccessoryFilters').onclick=()=>{for(const id of controls)$(id).value=id==='accessorySort'?'name':'';apply()};
for(const [id,delta] of [['accessoryPrev',-1],['accessoryNext',1]])$(id).onclick=()=>{page+=delta;render();$('accessoryResults').scrollIntoView({block:'center',behavior:'instant'})};
async function request(url,kind,cache,deadline){
 let error;
 for(let attempt=0;attempt<2;attempt++){
  const remaining=deadline-Date.now();if(remaining<=0)throw Error('Het laden duurt te lang.');
  const controller=new AbortController(),timeout=setTimeout(()=>controller.abort(),Math.min(20000,remaining));
  try{
   const res=await fetch(url,{cache:attempt?'reload':cache,signal:controller.signal});
   if(!res.ok){if(res.status>=400&&res.status<500&&res.status!==429)throw Error('Het assortiment is tijdelijk niet bereikbaar.');throw Error('Tijdelijke netwerkfout.')}
   return await res[kind]();
  }catch(e){error=e;}finally{clearTimeout(timeout)}
 }
 throw Error(error?.name==='AbortError'?'Het laden duurt te lang.':'Het assortiment is tijdelijk niet bereikbaar.');
}
async function load(){
 const deadline=Date.now()+90000;
 ready=false;controlsEnabled(false);grid.setAttribute('aria-busy','true');setStatus('Assortiment laden…');
 try{
  if(typeof DecompressionStream==='undefined'||!globalThis.crypto?.subtle)throw Error('Gebruik een recente versie van Chrome, Edge, Firefox of Safari.');
  manifest=await request('/data/'+dir+'/manifest.json','json','no-cache',deadline);
  if(!policy.validManifest(manifest,config)||!Number.isSafeInteger(manifest.count)||manifest.count<1)throw Error('Ongeldige catalogus.');
  const total=manifest.count.toLocaleString('nl-NL');
  setStatus(total+' artikelen gevonden · laden: 0%');
  let completed=0,next=0,stopped=false;const chunks=new Array(manifest.files.length);
  async function partWorker(){
   while(!stopped&&next<manifest.files.length){
    const i=next++,part=manifest.files[i];
    if(!/^catalog-\d{2}\.json\.gz$/.test(part.file)||!/^[a-f0-9]{64}$/.test(part.sha256))throw Error('Ongeldig catalogusbestand.');
    const bytes=await request('/data/'+dir+'/'+part.file+'?v='+part.sha256,'arrayBuffer','default',deadline);
    const hash=[...new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))].map(b=>b.toString(16).padStart(2,'0')).join('');
    if(hash!==part.sha256)throw Error('Bestandscontrole mislukt.');
    const data=await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).json();
    if(!Array.isArray(data)||data.length!==part.count)throw Error('Onvolledig catalogusbestand.');
    chunks[i]=data;completed++;
    if(!stopped)setStatus(total+' artikelen gevonden · laden: '+Math.round(completed/manifest.files.length*100)+'%');
   }
  }
  try{await Promise.all(Array.from({length:Math.min(4,manifest.files.length)},partWorker));}
  catch(e){stopped=true;throw e;}
  const rows=chunks.flat();if(rows.length!==manifest.count)throw Error('Onvolledig assortiment.');
  all=rows.map(r=>{
   if(!policy.validRow(r,config))throw Error('Ongeldige productgegevens of winkellink.');
   const image=policy.imageURL(r[3],config);
   const deviceMatches=devicePatterns.filter(([d,rx])=>rx.test(r[0])).map(([d])=>d);
   if(/\biPhone|\biPad|\bMacBook|\bAirPods/.test(r[0])&&!deviceMatches.includes('Apple'))deviceMatches.push('Apple');
   if(/\bGalaxy/.test(r[0])&&!deviceMatches.includes('Samsung'))deviceMatches.push('Samsung');
   const sourceType=types(r[2]),displayType=dir==='bax'&&r[2].trim().toLowerCase()==='tabletcomputers'?'Tabletaccessoires':dir==='coolblue'&&/^(?:smartphones|mobiele telefoons)$/i.test(r[2])&&/^Samsung Galaxy Tab S\d+(?: (?:Ultra|Plus|FE|Lite))? \d+(?:GB|TB) (?:Wifi|Wi-Fi|5G|LTE)\b/i.test(r[0])?'Tablets':cleanCatalogText(sourceType);
   return {name:cleanCatalogText(r[0]),brand:cleanCatalogText(r[1]),type:displayType,sourceType,image,id:r[4],url:r[8]||'',price:Number.isFinite(r[5])&&r[5]>0&&r[5]<=1000000?r[5]:null,delivery:Number.isFinite(r[6])&&r[6]>=0?r[6]:null,inStock:r[7]===true,search:norm(cleanCatalogText(r.slice(0,2).join(' '))+' '+displayType),devices:deviceMatches,models:phoneRules?[...new Set([...phoneRules.models(r[0]),...modelNames(r[0]).filter(m=>!/^\s*(?:iPhone|Galaxy\s+[AS]\d|Pixel\s+\d)/i.test(m))])]:modelNames(r[0]),exactPhoneModels:phoneRules?phoneRules.models(r[0]):[]};
  });
  const date=manifest.fetchedAt&&Number.isFinite(Date.parse(manifest.fetchedAt))?new Date(manifest.fetchedAt).toLocaleString('nl-NL',{dateStyle:'short',timeStyle:'short',timeZone:'Europe/Amsterdam'}):'onbekend';
  setStatus(total+' artikelen · bijgewerkt: '+date+(fresh()?'':' · prijzen niet actueel'));
  $('accessorySource').textContent='Alle '+total+' artikelen uit de Nederlandse affiliate-productfeed van '+shop+' · laatst opgehaald '+date+'. Vernieuwing staat elke zes uur gepland. Prijzen ouder dan 48 uur worden niet getoond.';
  const params=new URLSearchParams(location.search);$('accessoryQuery').value=params.get('zoek')||'';
  ready=true;controlsEnabled(true);apply();
 }catch(e){
  ready=false;controlsEnabled(false);setStatus('Het laden is niet gelukt. '+e.message,true);
  $('accessoryResults').textContent='Probeer opnieuw te laden of bekijk een andere winkel.';
  grid.replaceChildren();
 }finally{grid.setAttribute('aria-busy','false')}
}
load();
})();


