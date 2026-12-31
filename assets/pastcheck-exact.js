'use strict';
(()=>{
const $=id=>document.getElementById(id),C=KHPast,euro=n=>new Intl.NumberFormat('nl-NL',{style:'currency',currency:'EUR'}).format(n);
const params=new URLSearchParams(location.search),S=KHCatalogShops;
const sharedModel=params.get('model'),deviceTitle=(params.get('apparaat')||'').slice(0,200);
const phoneTypes=new Map([['Phone Cover','Hoesjes'],['Phone Screenprotector','Screenprotectors'],['Phone - Camera Protector','Camerabescherming']]);
const tabletTypes=new Map([['Tablet Cover','Tablethoesjes'],['Tablet Screenprotector','Screenprotectors'],['Tablet Keyboard','Toetsenborden'],['Tablet Stylus Pencils','Styluspennen']]);
const campaignRefs=new Map([
 ['instagram:reel_model','kh_hoesjes_ig_model'],
 ['instagram:reel_bestel','kh_hoesjes_ig_bestel'],
 ['facebook:reel_model','kh_hoesjes_fb_model'],
 ['facebook:reel_bestel','kh_hoesjes_fb_bestel'],
 ['instagram:bio','kh_hoesjes_ig_bio'],
 ['whatsapp:deelknop','kh_hoesjes_wa'],
 ['gedeeld:deelknop','kh_hoesjes_gedeeld']
]);
const phoneClickRef=params.get('utm_campaign')==='pastcheck_hoesjes'
 ? campaignRefs.get(params.get('utm_source')+':'+params.get('utm_content'))
 : undefined;
let tablets=[],tabletShown=12;
let phones=[],phoneManifest,phoneFiltered=[],shown=12,printerManifest,printers=[],printerRows=[];
const printerShops={coolblue:['printers'],expert:['Printers','All-in-one printers','Laser printers','Inkjet printers'],yorcom:['Printers'],ep:['printers']};
const printerCatalogs=new Map();let otherOffers=[],offerLimit=12,allLoading=false,allLoaded=false;
function el(tag,value,cls){const e=document.createElement(tag);if(value!==undefined)e.textContent=value;if(cls)e.className=cls;return e;}
function sourceLink(url,label){const a=el('a',label);a.href=url;a.target='_blank';a.rel='noopener noreferrer';return a;}
const date=s=>new Date(s).toLocaleString('nl-NL',{dateStyle:'short',timeStyle:'short'});
async function catalog(dir,merchant,status){
 const res=await fetch('/data/'+dir+'/manifest.json',{cache:'no-cache'});if(!res.ok)throw Error('Winkelgegevens zijn tijdelijk niet bereikbaar.');
 const m=await res.json(),cfg=S.shops[dir];if(!cfg||cfg.merchant!==merchant||!S.validManifest(m,cfg)||m.schema!==2||!Array.isArray(m.files)||!m.files.length||m.files.length>100||!Number.isInteger(m.count)||m.count<0)throw Error('Winkelgegevens konden niet worden gecontroleerd.');
 const chunks=new Array(m.files.length);let next=0,done=0;
 await Promise.all(Array.from({length:4},async()=>{while(next<m.files.length){const i=next++,p=m.files[i];if(!/^catalog-\d{2}\.json\.gz$/.test(p.file)||!/^[a-f0-9]{64}$/.test(p.sha256)||!Number.isInteger(p.count)||p.count<0||p.count>2000)throw Error('Ongeldig catalogusbestand.');
 const r=await fetch('/data/'+dir+'/'+p.file+'?v='+p.sha256);if(!r.ok)throw Error('Een deel van de winkelgegevens ontbreekt.');const bytes=await r.arrayBuffer();if(bytes.byteLength>5e6)throw Error('Catalogusbestand is te groot.');
 const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),b=>b.toString(16).padStart(2,'0')).join('');if(hash!==p.sha256)throw Error('De bestandscontrole is mislukt.');
 const rows=await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).json();if(!Array.isArray(rows)||rows.length!==p.count)throw Error('Onvolledige winkelgegevens.');chunks[i]=rows;status.textContent='Winkelgegevens laden: '+Math.round(++done/m.files.length*100)+'%';}}));
 const rows=chunks.flat();if(rows.length!==m.count)throw Error('Onvolledige catalogus.');return {manifest:m,rows:rows.filter(r=>S.validRow(r,cfg)&&r.length===(cfg.network==='tradetracker'?9:8)&&/^\d{1,20}$/.test(r[4])&&(r[5]===null||(typeof r[5]==='number'&&Number.isFinite(r[5])&&r[5]>0))&&(r[6]===null||(typeof r[6]==='number'&&Number.isFinite(r[6])&&r[6]>=0))&&typeof r[7]==='boolean')};
}
function product(row,shop,m){
 const card=el('article',undefined,'card'),img=el('img');img.src=C.imageURL(row[3],shop)||'/assets/productfoto-ontbreekt.svg';img.alt=row[0];img.loading='lazy';img.width=240;img.height=160;img.addEventListener('error',()=>{img.src='/assets/productfoto-ontbreekt.svg'},{once:true});card.append(img,el('h3',row[0]));
 const fresh=C.fresh(m.fetchedAt);card.append(el('p',fresh&&row[5]!==null?euro(row[5]):'Actuele prijs: zie winkel','price'));
 card.append(el('p',fresh?(row[6]===null?'Bezorgkosten: zie winkel':row[6]===0?'Geen bezorgkosten volgens winkelgegevens':euro(row[6])+' bezorgkosten'):'Gegevens ouder dan 48 uur of datum onbekend; controleer de winkel.'));
 if(fresh)card.append(el('p',row[7]?'Volgens winkelgegevens op voorraad':'Voorraad: controleer de winkel'));
 if(shop==='phone'||shop==='tablet')card.append(el('p',(shop==='tablet'?tabletTypes:phoneTypes).get(row[2])||row[2],'badge'));
 const a=el('a','Bekijk bij '+(shop==='coolblue'?'Coolblue':'Smartphonehoesjes.nl')+' ↗','button');a.href='https://www.awin1.com/pclick.php?p='+row[4]+'&a=3124230&m='+(shop==='coolblue'?'85161':'8261')+'&clickref='+(shop==='tablet'?(params.get('utm_campaign')==='pastcheck_tablets'&&params.get('utm_source')==='whatsapp'?'kh_tablets_wa':'kh_tablets_exact'):shop==='phone'&&phoneClickRef?phoneClickRef:'kh_pastcheck_exact');a.target='_blank';a.rel='sponsored noopener noreferrer';card.append(a);return card;
}
// Exact, reviewed catalog titles only. Never infer compatibility from a partial code.
function verifiedModel(shop,row){
 if(!printerShops[shop]?.includes(row[2]))return null;
 return printers.find(p=>shop==='coolblue'?row[0]===p.name:(p.shopTitles?.[shop]||[]).includes(row[0]))||null;
}
function printerOfferCard(row,shop,m){
 if(shop==='coolblue')return product(row,shop,m);
 const cfg=S.shops[shop],card=el('article',undefined,'card'),img=el('img');
 img.src=S.imageURL(row[3],cfg)||'/assets/productfoto-ontbreekt.svg';img.alt=row[0];img.loading='lazy';img.width=240;img.height=160;
 img.addEventListener('error',()=>{img.src='/assets/productfoto-ontbreekt.svg'},{once:true});
 card.append(img,el('h3',row[0]),el('p',cfg.name,'badge'));
 const fresh=C.fresh(m.fetchedAt);
 card.append(el('p',fresh&&row[5]!==null?euro(row[5]):'Actuele prijs: zie winkel','price'),el('p',fresh?(row[6]===null?'Bezorgkosten: zie winkel':row[6]===0?'Geen bezorgkosten volgens winkelgegevens':euro(row[6])+' bezorgkosten'):'Winkelgegevens ouder dan 48 uur; controleer de winkel.'));
 if(fresh)card.append(el('p',row[7]?'Volgens winkelgegevens op voorraad':'Voorraad: controleer de winkel'));
 const href=S.productLink({url:row[8],id:row[4],type:row[2]},cfg,C.norm);
 if(href){const a=el('a','Bekijk bij '+cfg.name+' ↗','button');a.href=href;a.target='_blank';a.rel='sponsored noopener noreferrer';card.append(a);}
 return card;
}
function matchingPrinterOffers(p){
 return [...printerCatalogs].flatMap(([shop,c])=>c.rows.filter(r=>verifiedModel(shop,r)===p).map(row=>({row,shop,manifest:c.manifest})));
}
function renderPrinterOffers(p){
 const offers=matchingPrinterOffers(p);
 $('printerOffers').replaceChildren(...offers.map(o=>printerOfferCard(o.row,o.shop,o.manifest)));
 $('printerOfferStatus').textContent=offers.length+' gevonden winkelaanbiedingen voor dit exacte model.';
 $('loadMoreShops').hidden=allLoaded;return offers;
}
function renderOtherOffers(){
 const query=C.norm($('offerSearch').value),shop=$('offerShop').value;
 const matches=otherOffers.filter(o=>(shop==='all'||o.shop===shop)&&query.split(' ').every(w=>C.norm(o.row[0]).includes(w)));
 $('offerResults').replaceChildren(...matches.slice(0,offerLimit).map(o=>printerOfferCard(o.row,o.shop,o.manifest)));
 $('offerCount').textContent=matches.length+' overige aanbiedingen (waaronder bundels). Passende inkt is nog niet bevestigd voor deze aanbiedingen.';
 $('offerMore').hidden=matches.length<=offerLimit;
}
async function loadOtherOffers(){
 if(allLoading)return;allLoading=true;$('loadOffers').disabled=true;
 const status=$('offerStatus');
 const missing=['expert','yorcom','ep'].filter(shop=>!printerCatalogs.has(shop));
 const results=await Promise.allSettled(missing.map(async shop=>{const c=await catalog(shop,S.shops[shop].merchant,$('status_'+shop));printerCatalogs.set(shop,c);$('status_'+shop).textContent=S.shops[shop].name+' geladen · '+date(c.manifest.fetchedAt);}));
 const failed=missing.filter((_,i)=>results[i].status==='rejected');
 failed.forEach(shop=>{$('status_'+shop).textContent=S.shops[shop].name+' tijdelijk niet beschikbaar';});
 allLoaded=!failed.length;allLoading=false;$('loadOffers').disabled=false;$('loadOffers').hidden=allLoaded;
 const all=[...printerCatalogs].flatMap(([shop,c])=>c.rows.filter(r=>printerShops[shop].includes(r[2])).map(row=>({row,shop,manifest:c.manifest})));
 const seen=new Set();otherOffers=all.filter(o=>!verifiedModel(o.shop,o.row)&&!seen.has(o.shop+':'+o.row[4])&&seen.add(o.shop+':'+o.row[4]));
 status.textContent=all.length+' printeraanbiedingen uit '+printerCatalogs.size+' winkelbestanden. '+(allLoaded?'Alle vier beschikbare winkelbestanden geladen.':'Niet alle winkelbestanden konden worden geladen.');
 $('offerControls').hidden=false;renderOtherOffers();printerOptions(false);
}
$('loadOffers').addEventListener('click',loadOtherOffers);
$('loadMoreShops').addEventListener('click',()=>{$('allPrinterOffers').open=true;loadOtherOffers();});
for(const id of ['offerSearch','offerShop'])$(id).addEventListener(id==='offerSearch'?'input':'change',()=>{offerLimit=12;renderOtherOffers();});
$('offerMore').addEventListener('click',()=>{offerLimit+=12;renderOtherOffers();});
// Only a single, fully equal model name can be confirmed directly. A partial
// name (even with one result), or ambiguous normalized name, still needs a choice.
function exactModelChoice(query,options){
 const value=C.norm(query);if(!value)return '';
 const matches=options.filter(name=>C.norm(name)===value);
 return matches.length===1?matches[0]:'';
}
function refreshExactModelAction(prefix){
 const search=$(prefix+'Search'),select=$(prefix+'Model'),button=$(prefix+'Exact');
 const exact=exactModelChoice(search.value,[...select.options].map(o=>o.value).filter(Boolean));
 button.hidden=select.disabled||!exact||select.value===exact;
 button.textContent=exact?'Kies exact model: '+exact:'Kies exact model';
 return button.hidden?'':exact;
}
for(const prefix of ['phone','tablet','printer']){
 const select=$(prefix+'Model'),button=$(prefix+'Exact');
 const choose=()=>{const exact=refreshExactModelAction(prefix);if(!exact)return false;select.value=exact;select.dispatchEvent(new Event('change',{bubbles:true}));return true;};
 button.addEventListener('click',choose);
 $(prefix+'Search').addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();if(!choose()&&!select.disabled)select.focus();}});
 select.addEventListener('change',()=>refreshExactModelAction(prefix));
}
function modelOptions(){
 const query=C.norm($('phoneSearch').value),selected=$('phoneModel').value;
 const models=[...new Set(phones.flatMap(p=>p.models))].filter(m=>query.split(' ').every(w=>m.includes(w))).sort((a,b)=>a.localeCompare(b,'nl',{numeric:true}));
 $('phoneModel').replaceChildren(new Option(models.length?'Kies het volledige model…':'Geen herkend model gevonden',''),...models.map(m=>new Option(m,m)));
 if(models.includes(selected))$('phoneModel').value=selected;
 $('phoneStatus').textContent=models.length+' modelnamen gevonden. Bron: Smartphonehoesjes.nl · winkelgegevens '+date(phoneManifest.fetchedAt)+'.';refreshExactModelAction('phone');renderPhones();
}
function renderPhones(){
 const model=$('phoneModel').value,type=$('phoneType').value;phoneFiltered=phones.filter(p=>p.models.includes(model)&&(type==='all'||p.row[2]===type));$('phoneResults').replaceChildren(...phoneFiltered.slice(0,shown).map(p=>product(p.row,'phone',phoneManifest)));
 $('phoneReason').hidden=!model;
 const share=$('phoneShare');
 $('phoneShareControls').hidden=!model;
 if(model){
  const link=new URL('/pastcheck-exact.html',location.origin);
  link.search=new URLSearchParams({model,soort:type==='all'?'alle':type,utm_source:'whatsapp',utm_medium:'share',utm_campaign:'pastcheck_hoesjes',utm_content:'deelknop'});
  link.hash='telefoon';
  share.href='https://wa.me/?text='+encodeURIComponent('Bekijk accessoires voor '+model+' op KoopHelder: '+link.href);
  link.searchParams.set('utm_source','gedeeld');
  $('phoneShareLink').value=link.href;
 }$('phoneMore').hidden=!model||shown>=phoneFiltered.length;
 if(model){$('phoneModelHint').hidden=true;$('phoneReason').replaceChildren(el('strong','Volgens de winkeltitel voor: '+model),el('p',phoneFiltered.length+' accessoires met deze volledige herkende modelnaam. '+Math.min(shown,phoneFiltered.length)+' getoond. Controleer de compatibiliteitslijst bij de winkel vóór je bestelt.'),el('p','Waarom deze selectie? De variant in de producttitel komt overeen met jouw keuze. De alfabetische volgorde is geen beoordeling of prijsranglijst.'));
 }
}
$('phoneSearch').addEventListener('input',()=>{shown=12;if(phoneManifest)modelOptions();});$('phoneModel').addEventListener('change',()=>{shown=12;renderPhones();});$('phoneMore').addEventListener('click',()=>{shown+=12;renderPhones();});$('phoneType').addEventListener('change',()=>{shown=12;renderPhones();});
async function loadPhones(){try{const c=await catalog('smartphonehoesjes','8261',$('phoneStatus'));phoneManifest=c.manifest;phones=c.rows.filter(r=>phoneTypes.has(r[2])).map(row=>({row,models:C.models(row[0])})).filter(p=>p.models.length);
 tablets=c.rows.filter(r=>tabletTypes.has(r[2])).map(row=>({row,models:C.tabletModels(row[0])})).filter(p=>p.models.length);
 initTablets();
 $('phoneModel').disabled=false;$('phoneType').disabled=false;
 const kind=params.get('soort');if(kind==='alle'||deviceTitle)$('phoneType').value='all';else if(phoneTypes.has(kind))$('phoneType').value=kind;
 modelOptions();
 const requested=sharedModel?C.exactPhoneQuery(sharedModel):C.phoneDeviceModel(deviceTitle);
 if(requested&&[...$('phoneModel').options].some(o=>o.value===requested)){$('phoneModel').value=requested;refreshExactModelAction('phone');renderPhones();}
 else if(deviceTitle||sharedModel){
  const models=C.models(deviceTitle||sharedModel);if(models.length===1){$('phoneSearch').value=models[0];modelOptions();}
  const hint=$('phoneModelHint');hint.hidden=false;hint.textContent='Geen automatische koppeling voor '+(deviceTitle||sharedModel)+'. Kies zelf de volledige juiste uitvoering; kies geen gelijkende variant.';
 }
}catch(e){$('tabletStatus').textContent=e.message;$('phoneStatus').textContent=e.message+' Probeer de pagina opnieuw te laden.';$('phoneModel').replaceChildren(new Option('Modelcheck nu niet beschikbaar',''));}}

function tabletOptions(){
 const query=C.norm($('tabletSearch').value),selected=$('tabletModel').value;
 const models=[...new Set(tablets.flatMap(p=>p.models))].filter(m=>query.split(' ').every(w=>m.includes(w))).sort((a,b)=>a.localeCompare(b,'nl',{numeric:true}));
 $('tabletModel').replaceChildren(new Option(models.length?'Kies het volledige model…':'Geen herkend model gevonden',''),...models.map(m=>new Option(m,m)));
 if(models.includes(selected))$('tabletModel').value=selected;
 $('tabletStatus').textContent=models.length+' tabletmodellen in '+tablets.length+' herkende accessoires. Winkelgegevens: '+date(phoneManifest.fetchedAt)+'.';refreshExactModelAction('tablet');renderTablets();
}
function renderTablets(){
 const model=$('tabletModel').value,type=$('tabletType').value;
 const matches=model?tablets.filter(p=>p.models.includes(model)&&(type==='all'||p.row[2]===type)):[];
 $('tabletResults').replaceChildren(...matches.slice(0,tabletShown).map(p=>product(p.row,'tablet',phoneManifest)));
 $('tabletReason').hidden=!model;$('tabletShareControls').hidden=!model;$('tabletMore').hidden=!model||tabletShown>=matches.length;
 if(!model)return;
 $('tabletHint').hidden=true;
 $('tabletReason').replaceChildren(el('strong','Volgens de winkeltitel voor: '+model),el('p',matches.length+' accessoires met deze volledige herkende modelnaam. '+Math.min(tabletShown,matches.length)+' getoond. Controleer het bouwjaar, typenummer, schermmaat en de compatibiliteit bij de winkel.'));
 const link=new URL('/pastcheck-exact.html',location.origin);
 link.search=new URLSearchParams({tablet:model,tabletsoort:type,utm_source:'whatsapp',utm_medium:'share',utm_campaign:'pastcheck_tablets'});link.hash='tablet';
 $('tabletShare').href='https://wa.me/?text='+encodeURIComponent('Bekijk tabletaccessoires voor '+model+' op KoopHelder: '+link.href);
 link.searchParams.set('utm_source','gedeeld');$('tabletShareLink').value=link.href;
}
function initTablets(){
 $('tabletModel').disabled=false;$('tabletType').disabled=false;
 const type=params.get('tabletsoort');if(tabletTypes.has(type)||type==='all')$('tabletType').value=type;
 tabletOptions();
 const requested=params.get('tablet');if(requested){
  const model=C.exactTabletQuery(requested);
  if(model&&[...$('tabletModel').options].some(o=>o.value===model)){$('tabletModel').value=model;refreshExactModelAction('tablet');renderTablets();}
  else{$('tabletHint').hidden=false;$('tabletHint').textContent='De gedeelde tabletuitvoering is niet herkend in de huidige winkelgegevens. Kies zelf uitsluitend het volledige juiste model.';}
 }
}
$('tabletSearch').addEventListener('input',()=>{tabletShown=12;if(phoneManifest)tabletOptions();});
$('tabletModel').addEventListener('change',()=>{tabletShown=12;renderTablets();});
$('tabletType').addEventListener('change',()=>{tabletShown=12;renderTablets();});
$('tabletMore').addEventListener('click',()=>{tabletShown+=12;renderTablets();});

const form=$('costForm'),field=name=>form.elements.namedItem(name);
function setField(name,value){field(name).value=value===undefined||value===null?'':value;}
function selectPrinter(){
 const p=printers.find(p=>p.name===$('printerModel').value);$('printerInfo').hidden=!p;if(!p)return;
 const share=new URL('/pastcheck-exact.html',location.origin);share.search=new URLSearchParams({printer:p.name,utm_source:'whatsapp',utm_medium:'share',utm_campaign:'pastcheck_printers'});share.hash='printer';$('printerShare').href='https://wa.me/?text='+encodeURIComponent('Bekijk passende inkt en toner voor '+p.name+' op KoopHelder: '+share.href);share.searchParams.set('utm_source','gedeeld');$('printerShareLink').value=share.href;
 const fresh=C.fresh(printerManifest.fetchedAt),row=printerRows.find(r=>r[0]===p.name&&r[2]==='printers'),ink=printerRows.filter(r=>p.inks.includes(r[0])&&['cartridges','toners','inktflesjes'].includes(r[2]));
 $('printerReason').replaceChildren(el('strong',p.family),el('p',p.note),sourceLink(p.source,p.sourceLabel+' ↗'),el('p','Modelkoppeling gecontroleerd op '+p.checkedAt+'. Winkelgegevens: '+date(printerManifest.fetchedAt)+'. Deze check gaat over de inktcode, niet over alle printerfuncties.'));
 const offers=renderPrinterOffers(p);
 $('inkResults').replaceChildren(...ink.map(r=>product(r,'coolblue',printerManifest)));if(!ink.length)$('inkResults').append(el('p','Geen geselecteerde inkt in het huidige assortiment gevonden. De inktcode hierboven blijft je controlepunt; beschikbaarheid is onbekend.'));
 form.reset();for(const name of ['colorPrice','colorYield'])field(name).required=false;const black=ink.find(r=>r[0]===p.black),color=ink.find(r=>r[0]===p.colorInk);
 const prices=offers.filter(o=>C.fresh(o.manifest.fetchedAt)&&o.row[7]&&Number.isFinite(o.row[5])).map(o=>o.row[5]);setField('purchase',prices.length?Math.min(...prices):null);setField('blackPrice',fresh?black?.[5]:null);setField('blackYield',p.blackYield);const colorParts=(p.colorInks||[]).map(name=>ink.find(r=>r[0]===name));
 const colorSetPrice=color?.[5]??(colorParts.length===3&&colorParts.every(r=>Number.isFinite(r?.[5]))?Math.round(colorParts.reduce((sum,r)=>sum+r[5],0)*100)/100:null);
 setField('colorPrice',fresh?colorSetPrice:null);setField('colorYield',p.colorYield);
 for(const name of ['colorShare','colorPrice','colorYield','includedColor'])field(name).disabled=!p.color;
 $('costSource').replaceChildren(el('span','Prijsvelden bij het kiezen van een model: '+(fresh?'laagste gevonden printerprijs op voorraad (exclusief verzending) en Coolblue-inktprijzen waar beschikbaar':'geen recente prijs; vul zelf in')+'. Opbrengst: '+(p.blackYield?'fabrieksopgave voor de genoemde zwarte verpakking':'nog invullen volgens jouw verpakking')+'. Na aanpassing rekenen we met jouw invoer. '));if(p.yieldSource)$('costSource').append(sourceLink(p.yieldSource,'Bron paginaopbrengst ↗'));
 $('costResult').textContent='Vul ontbrekende waarden in en bereken jouw gebruikskosten. Standaard is het kleuraandeel 0% en trekken we geen meegeleverde inkt af.';
}
$('printerModel').addEventListener('change',selectPrinter);
form.addEventListener('input',()=>{for(const name of ['colorPrice','colorYield'])field(name).required=Number(field('colorShare').value)>0;$('costResult').textContent='Je invoer is gewijzigd. Bereken opnieuw om de schatting bij te werken.';});
form.addEventListener('submit',e=>{e.preventDefault();const v={};for(const name of ['purchase','pages','years','blackPrice','blackYield','colorShare','colorPrice','colorYield','includedBlack','includedColor'])v[name]=field(name).disabled?0:field(name).value===''?NaN:Number(field(name).value);
 const color=v.colorShare>0;for(const name of ['colorPrice','colorYield'])field(name).required=color;
 const r=C.calculate(v);if(!r){$('costResult').textContent='Vul geldige prijzen en paginaopbrengsten in. Bij kleurenpagina’s zijn ook de prijs en opbrengst van de complete kleurset nodig.';return;}
 $('costResult').replaceChildren(el('p','Aanschaf + vervangende inkt / toner'),el('p',euro(r.total),'resultTotal'),el('p',r.totalPages.toLocaleString('nl-NL')+' pagina’s in '+v.years+' jaar · '+r.colorPages.toLocaleString('nl-NL')+' met kleur.'),el('p',r.blackPacks+' zwarte verpakkingen + '+r.colorPacks+' complete kleurverpakkingen = '+euro(r.ink)+' vervangende inkt/toner.'),el('p','Aanschaf '+euro(v.purchase)+'. Hele verpakkingen naar boven afgerond; resterende inkt kan na deze periode overblijven. Zie de uitgesloten kosten hieronder.'));
});
function printerOptions(reset=true){
 const query=C.norm($('printerSearch').value),selected=$('printerModel').value;
 const matches=printers.filter(p=>query.split(' ').every(w=>C.norm(p.name).includes(w)));
 $('printerModel').replaceChildren(new Option(matches.length?'Kies je exacte printer…':'Geen gecontroleerd model gevonden',''),...matches.map(p=>new Option(p.name,p.name)));
 if(matches.some(p=>p.name===selected))$('printerModel').value=selected;
 const available=matches.filter(p=>matchingPrinterOffers(p).length).length;
 $('printerStatus').textContent=matches.length+' gecontroleerde modelkoppelingen · '+available+' modellen gevonden in de geladen winkelgegevens. Staat jouw model er niet bij? Dan is de passende inkt nog niet bevestigd.';
 refreshExactModelAction('printer');
 if(reset){if(!selected||$('printerModel').value!==selected)selectPrinter();}else{const p=printers.find(p=>p.name===selected);if(p)renderPrinterOffers(p);}
}
$('printerSearch').addEventListener('input',()=>{if(printerManifest)printerOptions();});
async function loadPrinters(){try{const [res,c]=await Promise.all([fetch('/assets/pastcheck-models.json?v=20261228f',{cache:'no-cache'}),catalog('coolblue','85161',$('printerStatus'))]);if(!res.ok)throw Error('Modelcontrole tijdelijk niet beschikbaar.');const d=await res.json();printers=d.printers.map(p=>({...p,checkedAt:p.checkedAt||d.checkedAt}));printerManifest=c.manifest;printerRows=c.rows;printerCatalogs.set('coolblue',c);$('loadOffers').disabled=false;$('printerModel').disabled=false;printerOptions();const requested=params.get('printer');if(requested&&printers.some(p=>p.name===requested)){$('printerModel').value=requested;refreshExactModelAction('printer');selectPrinter();}}catch(e){$('printerStatus').textContent=e.message+' Probeer de pagina opnieuw te laden.';}}
loadPhones();loadPrinters();
})();
