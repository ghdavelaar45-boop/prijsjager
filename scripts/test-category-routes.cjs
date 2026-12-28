'use strict';
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const html=fs.readFileSync(require('node:path').join(__dirname,'../index.html'),'utf8');
const actualCats=html.match(/const cats=(\[.*?\]);/)[1];
const context={URL,URLSearchParams,category:'Alles',restoringPage:false,
 location:new URL('https://www.mijnkoophelder.nl/?pagina=producten&categorie=Drones'),
 history:{pushState(state,unused,path){context.location=new URL(path,context.location)},replaceState(state,unused,path){context.location=new URL(path,context.location)}},
 closeProductEntryStatus(){},syncSearchMetadata(){},closeDetails(){},closeSectionPanel(){},renderCats(){},render(){},
 openSectionPanel(){},requestedProductId(){return null},products:[],sectionRoutes:{producten:{}},syncOverlayState(){},document:{},window:{scrollTo(){}}
};
vm.createContext(context);
const source=(start,end)=>html.slice(html.indexOf(start),html.indexOf(end,html.indexOf(start)));
vm.runInContext('const cats='+actualCats+';'+source('function writePageAddress(','function syncOverlayState(')+source('function restorePageFromAddress(','const sectionRoutes='),context);
for(const category of vm.runInContext('cats',context)){
 context.category=category;
 vm.runInContext("writePageAddress('producten')",context);
 assert.equal(context.location.searchParams.get('categorie'),category==='Alles'?null:category);
 assert.equal(context.location.searchParams.get('pagina'),'producten');
 assert.equal(context.location.searchParams.has('product'),false);
}
context.category='Smartwatches';
vm.runInContext("writePageAddress('producten');writePageAddress(null,42388197228)",context);
assert.equal(context.location.searchParams.get('product'),'42388197228');
assert.equal(context.location.searchParams.has('categorie'),false,'product must not inherit stale category');
context.location=new URL('https://www.mijnkoophelder.nl/?pagina=producten&categorie=Drones');
vm.runInContext('restorePageFromAddress()',context);
assert.equal(context.category,'Drones');
context.location=new URL('https://www.mijnkoophelder.nl/?pagina=producten&categorie=Smartwatches');
vm.runInContext('restorePageFromAddress()',context);
assert.equal(context.category,'Smartwatches');
context.location=new URL('https://www.mijnkoophelder.nl/?pagina=producten');
vm.runInContext('restorePageFromAddress()',context);
assert.equal(context.category,'Alles');
context.location=new URL('https://www.mijnkoophelder.nl/?pagina=producten&categorie=onbekend');
vm.runInContext('restorePageFromAddress()',context);
assert.equal(context.category,'Alles');
context.category='Drones';
vm.runInContext("writePageAddress('producten');writePageAddress(null)",context);
assert.equal(context.location.searchParams.has('categorie'),false);
for(const m of html.matchAll(/<a\b[^>]*href="([^"]*)"[^>]*data-elite-category="([^"]*)"[^>]*>/g)){
 const category=m[2].replaceAll('&amp;','&');
 const url=new URL(m[1].replaceAll('&amp;','&'),'https://www.mijnkoophelder.nl/');
 assert.equal(url.searchParams.get('categorie'),category==='Alles'?null:category);
}
assert.match(html.split('function renderCats()')[1].split('function ')[0],/writePageAddress\('producten'\)/);
// Test the real metadata function before, during and after product catalog loading.
const meta={},canonical={href:''},heading={textContent:'Testproduct'};
let modalHidden=true;
const seoDocument={title:'',getElementById(id){return id==='modalTitle'?heading:id==='detailModal'?{classList:{contains:()=>modalHidden}}:null;},
 querySelector(selector){return selector==='link[rel="canonical"]'?canonical:(meta[selector]??={content:''});}};
const seo=vm.createContext({URL,location:new URL('https://www.mijnkoophelder.nl/'),document:seoDocument,detailProductId:null,productCatalogState:'loading'});
vm.runInContext(source('function requestedProductId(','function writePageAddress(')+source('function syncSearchMetadata(){',"document.addEventListener('DOMContentLoaded',syncSearchMetadata)"),seo);
function metadata(path,state,detailId,hidden,expectedCanonical,expectedIndex){
 seo.location=new URL(path,'https://www.mijnkoophelder.nl/');seo.productCatalogState=state;seo.detailProductId=detailId;modalHidden=hidden;
 vm.runInContext('syncSearchMetadata()',seo);
 assert.equal(canonical.href,'https://www.mijnkoophelder.nl/'+expectedCanonical);
 assert.equal(meta['meta[name="robots"]'].content,(expectedIndex?'index,follow':'noindex,follow')+',max-image-preview:large');
 assert.equal(meta['meta[property="og:url"]'].content,canonical.href);
}
metadata('?product=123&v=legacy','loading',null,true,'?product=123',true);
assert.equal(seoDocument.title,'Productgegevens laden | KoopHelder');
metadata('?product=123&v=legacy','ready',123,false,'?product=123',true);
assert.equal(seoDocument.title,'Testproduct | KoopHelder');
metadata('?product=123','ready',null,true,'',false);
metadata('?product=123','failed',null,true,'',false);
metadata('?product=123','ready',456,false,'',false);
metadata('?product=00123','loading',null,true,'?product=123',true);
for(const id of ['','not-a-number','0','-1','9007199254740992'])metadata('?product='+id,'loading',null,true,'',false);
metadata('?pagina=producten&categorie=Drones','ready',null,true,'?pagina=producten',true);
metadata('?pagina=favorieten','ready',null,true,'',false);
metadata('','ready',null,true,'',true);
console.log('Category routes: selection, direct links, product URL, back/forward and reset verified.');
