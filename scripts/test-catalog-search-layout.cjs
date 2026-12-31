const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const html=fs.readFileSync('index.html','utf8');
const page=html.slice(html.indexOf('<section class="section" id="producten">'),html.indexOf('<section class="panel hidden" id="comparison">'));
const pos=id=>page.indexOf('id="'+id+'"');
for(const id of ['catalogSearchForm','mainCatalogShop','mainCatalogType','categories','multiShopOnly','count','grid','resetFilters','activeCatalogFilters','actieStatus','actieLijst'])assert.equal((page.match(new RegExp('id="'+id+'"','g'))||[]).length,1,id);
assert(pos('catalogSearchForm')<pos('mainCatalogShop'));assert(pos('resetFilters')<pos('grid'));assert.equal(pos('catalogAffiliateNotice'),-1);assert(page.includes('<details class="kh-catalog-offers"><summary>'));assert(!page.includes('<details class="kh-catalog-offers" open'));
const nodes={zoek:{value:'DJI Mini'},mainCatalogShop:{value:'coolblue',selectedIndex:1,options:[{}, {textContent:'Coolblue'}]},mainCatalogType:{value:'Drones'},multiShopOnly:{checked:true},activeCatalogFilters:{},sort:{value:'asc'},catalogOrderNote:{classList:{toggle(_,v){nodes.catalogOrderNote.hidden=v}}}};
const context=vm.createContext({$:id=>nodes[id],category:'Drones',selectedBrand:'DJI',audioType:'Alle audio',onlyFav:false});
vm.runInContext(html.slice(html.indexOf('function updateActiveCatalogFilters('),html.indexOf('function render(){')),context);
vm.runInContext('updateActiveCatalogFilters()',context);
assert.equal(nodes.activeCatalogFilters.textContent,'Actieve filters: Zoekterm: DJI Mini · Drones · Coolblue · DJI · Meerdere winkels');assert(nodes.catalogOrderNote.hidden);
nodes.zoek.value='';nodes.mainCatalogShop.value='';nodes.mainCatalogType.value='';nodes.multiShopOnly.checked=false;nodes.sort.value='popular';context.category='Alles';context.selectedBrand='Alle merken';
vm.runInContext('updateActiveCatalogFilters()',context);assert.equal(nodes.activeCatalogFilters.textContent,'Geen filters geselecteerd');assert(!nodes.catalogOrderNote.hidden);
const wrap=html.match(/render=function\(\)\{if\(ready\)\{[^\n]+?\};/)[0];const renderCtx={ready:false,baseRender:()=>47};vm.runInNewContext(wrap+';this.result=render();',renderCtx);assert.equal(renderCtx.result,47);
assert(!/Advertentielinks:|commissie|vergoeding ontvangen/i.test(html.replace(/<footer\b[\s\S]*?<\/footer>/i,'')));
assert.doesNotMatch(html,/<footer[\s\S]*Advertentielinks:/);
assert(html.includes("category=c;\$('mainCatalogType').value='';"));
assert(!html.includes("selectedBrand=brand;visibleLimit=48;\$('zoek').value=''"));
assert(html.includes("measureSubmittedSearch(render());focusWithoutScroll(\$('count'));revealInPanel(\$('count'))"));
// Loading and a feed failure are not empty search results, even after changing filters.
function node(){const classes=new Set();return {textContent:'',attrs:{},classList:{add(c){classes.add(c)},toggle(c,v){if(v)classes.add(c);else classes.delete(c)},contains:c=>classes.has(c)},setAttribute(k,v){this.attrs[k]=v},replaceChildren(){this.cleared=true}};}
const stateNodes=Object.fromEntries(['grid','empty','loadMore','count'].map(id=>[id,node()]));
const state=vm.createContext({$:id=>stateNodes[id],productCatalogState:'loading'});
vm.runInContext(html.slice(html.indexOf('function catalogResultsReady('),html.indexOf('function render(){')),state);
for(const status of ['loading','failed']){state.productCatalogState=status;assert.equal(state.catalogResultsReady(),false);assert(stateNodes.grid.classList.contains('hidden'));assert(stateNodes.empty.classList.contains('hidden'));assert(stateNodes.loadMore.classList.contains('hidden'));assert.equal(stateNodes.grid.attrs['aria-busy'],String(status==='loading'));assert(!stateNodes.count.textContent.includes('0 producten'));}
state.productCatalogState='ready';assert.equal(state.catalogResultsReady(),true);assert(!stateNodes.grid.classList.contains('hidden'));assert.equal(stateNodes.grid.attrs['aria-busy'],'false');
assert(html.includes('if(!catalogResultsReady()){updateActiveCatalogFilters();return 0;}'));
assert(html.indexOf("let productCatalogState='loading'")<html.indexOf('function render(){'));
assert(html.includes("productCatalogState='ready';renderCats();render();"));
const failedPhoto=node(),photoNote=node();photoNote.textContent='Productfoto uit de officiële feed';state.catalogCardPhotoUnavailable(failedPhoto,photoNote,'📦');assert(failedPhoto.cleared);assert(failedPhoto.classList.contains('photoUnavailable'));assert.match(photoNote.textContent,/tijdelijk niet beschikbaar/);assert(!photoNote.textContent.includes('officiële feed'));
assert(html.includes('pic.onerror=()=>catalogCardPhotoUnavailable(v,photoNote,p.icon);pic.src=p.image;'));
// The refinement dropdown uses the validated main category and subtype.
const oven={cat:'Keukenapparatuur',subcat:'Ovens',feedType:'Ovens',fullFeedSource:'ep',exactMatch:{gtin:'1234',brand:'AEG'}};
const microwave={cat:'Keukenapparatuur',subcat:'Magnetrons',feedType:'Magnetrons',fullFeedSource:'ep'};
const holder={cat:'Accessoires',subcat:'Tabletaccessoires',feedType:'Tabletaccessoires',fullFeedSource:'bax'};
const television={cat:'Televisies',avGroup:'Televisies',subcat:'Televisies',fullFeedSource:'ep'};
const typeFilter={value:'',options:[],replaceChildren(...args){this.options=args;this.value=''},append(x){this.options.push(x)}};
const refine={category:'Keukenapparatuur',ready:true,products:[oven,{...oven,fullFeedSource:'expert'},microwave,holder,television],shopFilter:{value:''},typeFilter,window:{},Option:function(text,value){this.textContent=text;this.value=value},$:()=>({checked:refine.multiple}),multiple:false,categoryMatches:p=>refine.category==='Alles'||(refine.category==='Beeld & Geluid'?!!p.avGroup:p.cat===refine.category)};
vm.runInNewContext(html.slice(html.indexOf('function catalogRefineGroup('),html.indexOf('render=function(){if(ready)')),refine);
refine.updateTypes();
assert.deepEqual(typeFilter.options.map(o=>o.textContent),['Alle productsoorten','Magnetrons (1)','Ovens (1)']);
typeFilter.value='Ovens';assert(refine.window.koopHelderFullFilter(oven));assert(!refine.window.koopHelderFullFilter(microwave));
refine.shopFilter.value='ep';refine.updateTypes();assert.equal(typeFilter.value,'Ovens');
// Changing shops must retain a still-available refinement; updateTypes removes it only if unavailable.
refine.render=refine.updateTypes;refine.selectedBrand='AEG';refine.visibleLimit=96;
vm.runInNewContext(html.match(/shopFilter\.onchange=\(\)=>\{[^\n]+?\};/)[0],refine);
refine.shopFilter.onchange();assert.equal(typeFilter.value,'Ovens');assert.equal(refine.visibleLimit,48);
refine.shopFilter.value='bax';refine.shopFilter.onchange();assert.equal(typeFilter.value,'');
refine.shopFilter.value='ep';typeFilter.value='Ovens';
refine.multiple=true;refine.updateTypes();assert.deepEqual(typeFilter.options.map(o=>o.textContent),['Alle productsoorten','Ovens (1)']);
refine.multiple=false;refine.shopFilter.value='';refine.category='Alles';refine.updateTypes();
assert.deepEqual(typeFilter.options.map(o=>o.value),['','Accessoires','Keukenapparatuur','Televisies']);assert.equal(typeFilter.value,'');
refine.category='Beeld & Geluid';refine.updateTypes();assert.deepEqual(typeFilter.options.map(o=>o.value),['','Televisies']);
refine.category='Accessoires';refine.updateTypes();assert.deepEqual(typeFilter.options.map(o=>o.value),['','Tabletaccessoires']);
console.log('Catalog layout: collapsed promotions, search-first, reset within reach, filter state, preserved search term, accurate search-result return, load/failure states and photo fallback verified.');

// Model codes are forgiving of punctuation and accents without replacing or
// changing any source title or treating a different model as a match.
const search=vm.createContext({brandOf:p=>p.brand,accessoryFamilyFor:p=>p.cat==='Audio'});
vm.runInContext(html.slice(html.indexOf('const catalogSearchIndex=new WeakMap();'),html.indexOf('function updateActiveCatalogFilters(')),search);
const products=[{id:1,name:'Sony WH-1000XM5',cat:'Audio',brand:'Sony',imageIsFeed:true},{id:2,name:'Sony WH-1000XM6',cat:'Audio',brand:'Sony',imageIsFeed:true},{id:3,name:'Föhn 2000',cat:'Huishouden',brand:'Merk'},{id:4,name:'Samsung S25+',cat:'Smartphones',brand:'Samsung'},{id:5,name:'Samsung S25',cat:'Smartphones',brand:'Samsung'},{id:6,name:'Sony WH1000XM5',cat:'Audio',brand:'Sony'}];
const ids=q=>products.filter(p=>search.catalogMatchesQuery(p,search.catalogQuery(q))).map(p=>p.id);
assert.deepEqual(ids('sony wh1000xm5'),[1,6]);assert.deepEqual(ids('SONY WH-1000XM5'),[1,6]);assert.deepEqual(ids('fohn'),[3]);assert.deepEqual(ids('S25+'),[4]);assert.deepEqual(ids('WH-1000XM6'),[2]);assert.equal(search.catalogSearchKey(products[0]),search.catalogSearchKey(products[0]));assert.equal(products[0].name,'Sony WH-1000XM5');
// Featured queue optimisation must preserve the existing order including non-featured categories.
const sample=Array.from({length:220},(_,i)=>({id:i,name:'Model '+(220-i),cat:['Audio','Smartphones','Laptops','Televisies','Keukenapparatuur','Accessoires'][i%6],brand:['Sony','LG','Acer','Unknown','ASUS','Asus'][i%6],imageIsFeed:i%4!==0}));
function reference(items){const categories=['Smartphones','Laptops','Televisies','Audio','Keukenapparatuur'],brands=['Samsung','Apple','Google','Motorola','OnePlus','Acer','Lenovo','HP','Asus','ASUS','LG','Philips','Sony','JBL','Bose','Sennheiser'];const rank=p=>{const i=brands.findIndex(b=>b.toLowerCase()===p.brand.toLowerCase());return i<0?brands.length:i};const sorted=items.slice().sort((a,b)=>Number(!a.imageIsFeed)-Number(!b.imageIsFeed)||rank(a)-rank(b)||a.name.localeCompare(b.name,'nl'));const queues=categories.map(cat=>{const groups=new Map();for(const p of sorted)if(p.cat===cat){if(!groups.has(p.brand))groups.set(p.brand,[]);groups.get(p.brand).push(p)}const q=[];let remains=true;while(remains){remains=false;for(const g of groups.values())if(g.length){q.push(g.shift());remains=true}}return q});const selected=[];let remains=true;while(remains&&selected.length<48){remains=false;for(const q of queues)if(q.length&&selected.length<48){selected.push(q.shift());remains=true}}const ids=new Set(selected.map(p=>p.id));return selected.concat(items.filter(p=>!ids.has(p.id)))}
assert.deepEqual(Array.from(search.orderFeaturedProducts(sample),p=>p.id),reference(sample).map(p=>p.id));
assert.doesNotMatch(html,/p\.name\s*=\s*catalogSearchText/);
console.log('Catalog search: accent/hyphen tolerant, exact model variants, reused cached keys, original titles and existing featured order verified.');

// Category-specific filters only use explicit title facts; private variants remain separate.
const facts=vm.createContext({window:{},fav:[],compare:[]});
vm.runInContext(html.slice(html.indexOf('function titleSpecRows('),html.indexOf('function specRows(')),facts);
vm.runInContext(html.slice(html.indexOf('const catalogFeatureLabels='),html.indexOf('function updateActiveCatalogFilters(')),facts);
function model(name,cat){return {name,cat,feedDescription:true};}
assert.deepEqual(Array.from(facts.catalogFeatureKeys(model('Phone 5G OLED','Smartphones'))),['Mobiel netwerk: 5G','Schermtechniek: OLED']);
assert(!facts.catalogFeatureKeys(model('Phone 5GHz','Smartphones')).includes('Mobiel netwerk: 5G'));
assert(!facts.catalogFeatureKeys(model('Laptop 512 GB SSD 16 GB RAM','Laptops')).includes('Werkgeheugen: 512 GB'));
assert(facts.catalogFeatureKeys(model('Laptop 512 GB SSD 16 GB RAM','Laptops')).includes('SSD: 512 GB'));
assert.equal(facts.catalogFeatureKeys(model('OLED TV','Accessoires')).length,0);
const mobile={id:1,name:'Apple iPhone 15 128GB Black',brand:'Apple',feedType:'Smartphones',fullFeedSource:'mobielnl',feedDescription:true,imageIsFeed:true,image:'https://example.test/x',rawFeedPrice:735,deliveryCost:null,inStock:true,priceFetchedAt:'2026-12-31'};
const dup={...mobile,id:2},different={...mobile,id:3,name:'Apple iPhone 15 128GB Blue'},otherPrice={...mobile,id:4,rawFeedPrice:740},otherShop={...mobile,id:5,fullFeedSource:'coolblue'};
assert.deepEqual(Array.from(facts.catalogUniqueOffers([mobile,dup,different,otherPrice,otherShop]),p=>p.id),[1,3,4,5]);
facts.fav.push(2);assert.deepEqual(Array.from(facts.catalogUniqueOffers([mobile,dup]),p=>p.id),[2]);
assert.deepEqual(Array.from(facts.catalogUniqueOffers([{...mobile,imageIsFeed:false},{...dup,imageIsFeed:false}]),p=>p.id),[1,2]);
console.log('Catalog feature evidence and exact Mobiel.nl duplicate presentation passed; distinct variants, prices, shops and saved IDs retained.');
