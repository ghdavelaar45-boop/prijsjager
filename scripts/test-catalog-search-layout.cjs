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
assert.match(html,/<footer[\s\S]*Advertentielinks:/);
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
assert(html.includes('if(!catalogResultsReady())return 0;'));
assert(html.indexOf("let productCatalogState='loading'")<html.indexOf('function render(){'));
assert(html.includes("productCatalogState='ready';renderCats();render();"));
const failedPhoto=node(),photoNote=node();photoNote.textContent='Productfoto uit de officiële feed';state.catalogCardPhotoUnavailable(failedPhoto,photoNote,'📦');assert(failedPhoto.cleared);assert(failedPhoto.classList.contains('photoUnavailable'));assert.match(photoNote.textContent,/tijdelijk niet beschikbaar/);assert(!photoNote.textContent.includes('officiële feed'));
assert(html.includes('pic.onerror=()=>catalogCardPhotoUnavailable(v,photoNote,p.icon);pic.src=p.image;'));
console.log('Catalog layout: collapsed promotions, search-first, reset within reach, filter state, preserved search term, accurate search-result return, load/failure states and photo fallback verified.');
