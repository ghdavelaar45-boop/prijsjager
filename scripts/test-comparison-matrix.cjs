const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const html=fs.readFileSync('index.html','utf8');
function node(tag){return {tag,children:[],dataset:{},attrs:{},textContent:'',append(...v){this.children.push(...v)},replaceChildren(...v){this.children=v},setAttribute(k,v){this.attrs[k]=v},querySelector(){return node('a')}}}
const document={createElement:node},nodes={compareTable:node('div')},stamp=new Date().toISOString();
const awin='https://www.awin1.com/pclick.php?p=123&a=3124230&m=85161',tt='https://www.expert.nl/tt/?tt=5515_254727_518245_&r=https%3A%2F%2Fwww.expert.nl%2Fproduct';
const a={shop:'Coolblue',url:awin,rawFeedPrice:99,priceFetchedAt:stamp,deliveryCost:4.95,inStock:true};
const b={shop:'Expert.nl',url:tt,rawFeedPrice:95,priceFetchedAt:stamp,deliveryCost:null,inStock:false};
const p1={id:123,name:'Model A',brand:'A',cat:'Drones',subcat:'Drones',feedDescription:true,offers:[b,a],exactMatch:{gtin:'04006381333931'}};
const p2={id:456,name:'Model B',brand:'B',cat:'Drones',subcat:'Drones',feedDescription:true,offers:[{...b,rawFeedPrice:88,deliveryCost:3.95}],fullFeedSource:'expert'};
const p3={id:789,name:'Model C',brand:'C',cat:'Drones',feedDescription:true,offers:[{...a,priceFetchedAt:'2020-01-01'}]};
const products=[p1,p2,p3];let opened;
const context=vm.createContext({document,window:{},URL,Date,Map,Set,Intl,products,compare:[123,456,789],guideSelected:[],$:id=>nodes[id],brandOf:p=>p.brand,euro:n=>new Intl.NumberFormat('nl-NL',{style:'currency',currency:'EUR'}).format(n),offersOf:p=>p.offers,trackedShopUrl:url=>url,productSpecText:()=> 'Geen bevestigde specificaties',accessoryFamilyFor:()=> 'drones',buildAccessoryPreview:()=>node('details'),render(){},showDetails(p){opened=p.id},focusWithoutScroll(){}});
vm.runInContext(html.slice(html.indexOf('function titleSpecRows('),html.indexOf('function comparisonOfferRows(')),context);
vm.runInContext(html.match(/<script id="exactShopPrices">([\s\S]*?)<\/script>/)[1],context);
vm.runInContext(html.slice(html.indexOf('function comparisonModelOffers('),html.indexOf('\n}',html.indexOf('function renderComparison(){'))+2),context);
const flat=e=>[e,...(e.children||[]).flatMap(x=>typeof x==='object'?flat(x):[])],text=e=>flat(e).map(x=>x.textContent).join(' ');
function row(label){return flat(nodes.compareTable).find(x=>x.tag==='tr'&&x.children[0]?.textContent===label)}
context.renderComparison();
assert.equal(row('Product').children.length,4);assert.deepEqual(row('Winkel').children.slice(1).map(x=>x.textContent),['Coolblue','Expert.nl','Coolblue']);
assert.match(row('Productprijs').children[1].textContent,/99,00/);assert.match(row('Totaalprijs').children[1].textContent,/103,95/);assert.match(row('Totaalprijs').children[2].textContent,/91,95/);
assert.equal(row('Productprijs').children[3].textContent,'Zie winkel');assert.equal(row('Totaalprijs').children[3].textContent,'Onbekend');
assert.deepEqual(row('Voorraad').children.slice(1).map(x=>x.textContent),['Volgens feed op voorraad','Voorraad niet bevestigd','Geen actuele voorraadgegevens']);
assert.match(text(row('Andere winkels')),/Expert.nl.*95,00.*onbekend/);
const links=flat(nodes.compareTable).filter(e=>e.className==='shopBtn');assert(links.some(x=>x.href===awin&&x.rel.includes('sponsored')));assert(links.some(x=>x.href===tt&&x.rel.includes('sponsored')));
const photos=flat(nodes.compareTable).filter(e=>e.className==='kh-compare-photo');photos[0].onclick();assert.equal(opened,123);
assert.doesNotMatch(text(nodes.compareTable),/Advertentielinks|commissie|vergoeding ontvangen/i);
const remove=flat(nodes.compareTable).find(x=>x.className==='kh-compare-remove');remove.onclick();assert.equal(context.compare.length,2);assert.equal(row('Product').children.length,3);
context.compare=[456];context.renderComparison();assert.match(text(nodes.compareTable),/Voeg een tweede product toe/);context.compare=[];context.renderComparison();assert.match(text(nodes.compareTable),/0 van 3 producten geselecteerd/);assert(!row('Product'));
assert.match(html,/kh-compare-scroll\{[^}]*overflow-x:auto/);assert.match(html,/kh-compare-matrix tr>:first-child\{[^}]*position:sticky/);
console.log('Comparison matrix: aligned rows, exact offer links, same-store totals, stale prices, optional other shops, photo and remove actions, one/empty selections and mobile scrolling verified.');

// Only equal, confirmed descriptive rows may disappear. Commercial data and
// incomplete specifications must stay available even when both are missing.
context.compare=[123,456];context.renderComparison();
const toggle=flat(nodes.compareTable).find(x=>x.className==='secondary kh-compare-differences');assert(toggle);assert.equal(toggle.attrs['aria-pressed'],'false');assert(row('Categorie'));
toggle.onclick();assert(!row('Categorie'));assert(row('Merk'));assert(row('Productprijs'));assert(row('Totaalprijs'));assert(row('Voorraad'));assert(row('Naar de winkel'));assert(row('Bron specificaties'));assert.match(text(nodes.compareTable),/gelijke bevestigde kenmerken verborgen/);
const back=flat(nodes.compareTable).find(x=>x.className==='secondary kh-compare-differences');assert.equal(back.attrs['aria-pressed'],'true');back.onclick();assert(row('Categorie'));
assert.equal(context.comparisonEqualKnown(['Onbekend','Onbekend']),false);assert.equal(context.comparisonEqualKnown(['Niet vermeld','Niet vermeld']),false);assert.equal(context.comparisonEqualKnown(['128 GB','128 GB']),true);assert.equal(context.comparisonEqualKnown(['128 GB','256 GB']),false);
p2.cat='Laptops';context.renderComparison();assert.match(text(nodes.compareTable),/verschillende productcategorieën/);p2.cat='Drones';
console.log('Comparison differences: equal confirmed features hidden only on request, commercial and missing rows remain, mixed categories explicitly noted.');
