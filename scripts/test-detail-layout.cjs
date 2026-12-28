const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const html=fs.readFileSync('index.html','utf8');
function node(tag){return {tag,children:[],dataset:{},attrs:{},textContent:'',append(...v){this.children.push(...v)},setAttribute(k,v){this.attrs[k]=v},replaceChildren(...v){this.children=v},classList:{remove(){}},style:{}}}
const document={createElement:node,createTextNode:t=>t,activeElement:null};
const nodes={modalContent:node('div'),detailModal:node('main'),modalTitle:node('h1')};
const context=vm.createContext({document,window:{scrollTo(){}},URL,Date,Map,Set,Intl,$:id=>nodes[id],brandOf:p=>p.brand,offersOf:p=>p.offers,euro:n=>new Intl.NumberFormat('nl-NL',{style:'currency',currency:'EUR'}).format(n),trackedShopUrl:(url)=>url,productSpecText:()=> 'Geen bevestigde specificaties',buildAccessoryPreview:()=>node('details'),officialSupport:{},fav:[],save(){},render(){},syncOverlayState(){},writePageAddress(){},focusWithoutScroll(){},detailReturnFocus:null,detailProductId:null});
vm.runInContext(html.slice(html.indexOf('function titleSpecRows('),html.indexOf('function comparisonOfferRows(')),context);
vm.runInContext(html.match(/<script id="exactShopPrices">([\s\S]*?)<\/script>/)[1],context);
vm.runInContext(html.slice(html.indexOf('function detailOfferPanel('),html.indexOf("\n\n$('closeModal')")),context);
const now=new Date().toISOString();
const awin='https://www.awin1.com/pclick.php?p=123&a=3124230&m=85161',tt='https://www.expert.nl/tt/?tt=5515_254727_518245_&r=https%3A%2F%2Fwww.expert.nl%2Fproduct';
const a={shop:'Coolblue',url:awin,rawFeedPrice:99,priceFetchedAt:now,deliveryCost:4.95,inStock:true};
const b={shop:'Expert.nl',url:tt,rawFeedPrice:95,priceFetchedAt:now,deliveryCost:null,inStock:false};
const product={id:123,name:'Testproduct',brand:'Test',cat:'Drones',subcat:'Drones',feedDescription:true,photoSource:'Coolblue',imageIsFeed:false,offers:[a]};
const flatten=e=>[e,...(e.children||[]).flatMap(x=>typeof x==='object'?flatten(x):[])];
const find=(e,cls)=>flatten(e).find(x=>x.className===cls);
const texts=e=>flatten(e).map(x=>x.textContent).join(' ');
function links(e){return flatten(e).filter(x=>x.className==='shopBtn')}
let panel=context.detailOfferPanel(product);
assert.match(texts(panel),/99,00/);assert.match(texts(panel),/103,95/);assert.match(texts(panel),/4,95/);assert.match(texts(panel),/Volgens feed op voorraad/);assert.equal(links(panel)[0].href,awin);assert.match(links(panel)[0].rel,/sponsored/);
panel=context.detailOfferPanel({...product,offers:[b],fullFeedSource:'expert'});
assert.match(texts(panel),/95,00/);assert.match(texts(panel),/Onbekend/);assert.match(texts(panel),/Voorraad niet bevestigd/);assert.equal(links(panel)[0].href,tt);assert.match(links(panel)[0].rel,/sponsored/);
panel=context.detailOfferPanel({...product,offers:[{...a,priceFetchedAt:'2020-01-01'}]});assert.match(texts(panel),/Zie winkel/);assert.match(texts(panel),/Geen actuele voorraadgegevens/);assert(!texts(panel).includes('99,00'));assert(!texts(panel).includes('103,95'));
panel=context.detailOfferPanel({...product,offers:[b,a],exactMatch:{gtin:'04006381333931'}});assert.deepEqual(links(panel).map(x=>x.href),[awin,tt]);assert.match(texts(panel),/04006381333931/);
context.showDetails(product);
const content=nodes.modalContent;assert.equal(content.children[0].className,'kh-detail-header');assert.equal(content.children[0].children[1].id,'modalTitle');assert.equal(content.children[1].className,'kh-detail-main');assert(find(content,'kh-detail-offers'));assert(find(content,'detailActions'));assert(find(content,'specTable'));assert.equal(find(content,'modalPhoto').src,'/assets/productfoto-ontbreekt.svg');find(content,'modalPhoto').onerror();assert.match(find(content,'noteSmall').textContent,/geen productfoto/);
assert.match(html,/@media\(max-width:700px\)\{#detailModal \.kh-detail-main\{grid-template-columns:minmax\(0,1fr\)/);
console.log('Product details: responsive layout, exact model links, confirmed/stale prices, delivery, stock, and missing-image fallback verified.');
