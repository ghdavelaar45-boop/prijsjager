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
