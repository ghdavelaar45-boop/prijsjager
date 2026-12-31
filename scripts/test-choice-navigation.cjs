const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm');
const html=fs.readFileSync('index.html','utf8');
const nodes=new Map();
function node(){return {value:'',textContent:'',attrs:{},style:{},children:[],classList:{hidden:true,add(){this.hidden=true},remove(){this.hidden=false},toggle(_,v){this.hidden=v}},setAttribute(k,v){this.attrs[k]=v},append(...v){this.children.push(...v)},addEventListener(){},querySelector(){return node()}}}
function $(id){if(!nodes.has(id))nodes.set(id,node());return nodes.get(id)}
const source={value:'both'},model={value:''};
const catalog=[1,2,3].map(id=>({id:String(id),name:'Drone '+id,source:'coolblue',shop:'Coolblue',type:'Drones',brand:'DJI',price:100,fetchedAt:'fresh',search:'drone dji',url:'https://example.test/'}));
const products=catalog.map(p=>({id:Number(p.id),name:p.name,fullFeedSource:p.source,cat:'Drones'}));
let cards,opened,selectedDetail;
const context=vm.createContext({$,source,model,catalog,products,loading:false,guideSelected:[],cats:['Alles','Drones','Audio','Camera’s','Beeld & Geluid','Keukenapparatuur','Smartphones'],originalSubmit(){},normalize:s=>s.toLowerCase(),priceFresh:()=>true,euro:p=>'€'+p,document:{createElement:node},window:{},addGuideCopy(){},renderGuideOptions(items,make,summary){cards=items.map(make);summary(items.length)},openSectionPanel(key){opened=key},focusWithoutScroll(){},revealInPanel(){},showDetails(p){selectedDetail=p}});
const helpers=html.slice(html.indexOf('function setGuideBrowse('),html.indexOf('function showGuideResults('));
const submit=html.slice(html.indexOf("$('guideForm').onsubmit=e=>{const which=source.value"),html.indexOf("source.addEventListener('change'"));
assert(submit.includes('renderGuideOptions'));
vm.runInContext(helpers+'\n'+submit,context);
function run(which,type='Drones'){source.value=which;$('guideType').value=type;opened=null;$('guideForm').onsubmit({preventDefault(){}});assert.equal(opened,'keuzehulp');assert.equal($('guideResults').classList.hidden,false);}
run('both');
assert.match($('guideSummary').textContent,/alle winkels/);
assert.equal($('guideBrowse').attrs['data-elite-category'],'Drones');
assert.equal($('guideCompare').classList.hidden,false);
assert.equal(context.guideSelected.length,3);
cards[0].children.find(n=>n.textContent==='Bekijk productdetails').onclick();
assert.equal(selectedDetail.id,1);
for(const [source,category,label] of [['av','Beeld & Geluid',/beeld & geluid/],['kitchen','Keukenapparatuur',/keukenapparatuur/],['coolblue','Drones',/Coolblue/]]){run(source);assert.match($('guideSummary').textContent,label);assert.equal($('guideBrowse').attrs['data-elite-category'],category);}
products[0].name='Different model';run('both');assert.equal($('guideCompare').classList.hidden,true);assert(!cards[0].children.some(n=>n.textContent==='Bekijk productdetails'));
run('both','missing');assert.equal($('guideCompare').classList.hidden,true);assert.match($('guideSummary').textContent,/0 opties/);assert.equal($('guideBrowse').attrs['data-elite-category'],'Alles');
assert.equal(vm.runInContext("curatedGuideCategory('drones')",context),'Drones');
assert.equal(vm.runInContext("curatedGuideCategory('camera')",context),'Camera’s');
assert.equal(vm.runInContext("curatedGuideCategory('headphones')",context),'Audio');
console.log('Choice guide: full-catalog submission, source labels, category routes, exact model details and comparisons verified.');

// Searchable native select lists: use the same production functions, and only
// actual option values. Typing in the helper must never silently change a filter.
const listNodes=new Map();
function listNode(id){if(!listNodes.has(id))listNodes.set(id,{value:'',children:[],textContent:'',disabled:false,validity:'',listeners:{},classList:{hidden:true,add(){this.hidden=true},toggle(_,v){this.hidden=v}},replaceChildren(...args){this.children=args;this.value=args[0]?.value??''},append(v){this.children.push(v)},setCustomValidity(v){this.validity=v},addEventListener(k,fn){this.listeners[k]=fn},focus(){this.focused=true}});return listNodes.get(id)}
function Option(text,value){this.text=text;this.value=value;}
const listSource={value:'both'},listContext=vm.createContext({$:listNode,source:listSource,Option,normalize:s=>String(s).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim()});
const listCode=html.slice(html.indexOf('const guideListEntries=new Map();'),html.indexOf('function clear(){ $(\'guideResults\')'));
vm.runInContext(listCode,listContext);
const types=['Televisies','Televisiebeugels','Laptops','3D printers','Één test',...Array.from({length:20},(_,i)=>'Type '+i)];
listContext.types=types;
vm.runInContext("fill('guideType',types,'Alle productsoorten')",listContext);
const type=listNode('guideType'),typeSearch=listNode('guideTypeSearch'),typeHint=listNode('guideTypeSearchHint');
assert.equal(type.children.length,types.length+1);assert.equal(typeSearch.disabled,false);
typeSearch.value='TELEVISIE';typeSearch.listeners.input();assert.deepEqual(type.children.map(o=>o.value),['','Televisies','Televisiebeugels']);assert(typeSearch.validity);assert.match(typeHint.textContent,/2 mogelijkheden/);assert.equal(type.value,'');
type.value='Televisies';type.listeners.change();assert.equal(type.value,'Televisies');assert.equal(typeSearch.value,'');assert.equal(typeSearch.validity,'');assert.equal(type.children.length,types.length+1);
typeSearch.value='een test';typeSearch.listeners.input();assert(type.children.some(o=>o.value==='Één test'));assert.equal(type.value,'Televisies');assert(typeSearch.validity);
typeSearch.value='geen-bestaand-type';typeSearch.listeners.input();assert.match(typeHint.textContent,/Geen mogelijkheden/);assert.equal(type.value,'Televisies');
typeSearch.value='';typeSearch.listeners.input();assert.equal(type.children.length,types.length+1);assert.equal(typeSearch.validity,'');
let prevented=false;typeSearch.listeners.keydown({key:'Enter',preventDefault(){prevented=true}});assert(prevented&&type.focused);
listContext.brands=['Samsung','Sony',...Array.from({length:14},(_,i)=>'Merk '+i)];vm.runInContext("fill('guideNeed',brands,'Geen merkvoorkeur')",listContext);
const brand=listNode('guideNeed'),brandSearch=listNode('guideNeedSearch');brandSearch.value='sam';brandSearch.listeners.input();assert.deepEqual(brand.children.map(o=>o.value),['','Samsung']);assert(brandSearch.validity);
brand.value='Samsung';brand.listeners.change();assert.equal(brand.value,'Samsung');assert.equal(brandSearch.validity,'');
vm.runInContext("fill('guideNeed',['Sony'],'Geen merkvoorkeur')",listContext);assert.equal(brand.value,'');assert(brandSearch.disabled);assert(listNode('guideNeedSearchWrap').classList.hidden);
vm.runInContext('guideListsEnabled(false)',listContext);assert(typeSearch.disabled&&brandSearch.disabled);assert.equal(typeSearch.validity,'');assert(listNode('guideTypeSearchWrap').classList.hidden);
listSource.value='curated';vm.runInContext("fill('guideType',types,'')",listContext);assert(typeSearch.disabled);assert(listNode('guideTypeSearchWrap').classList.hidden);
console.log('Choice guide option search: case/accent-insensitive, exact choices, no hidden filter changes, zero matches, keyboard, category/brand reset, curated mode verified.');
