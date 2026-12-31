import assert from 'node:assert/strict';
import worker from '../workers/zoekmeting/worker.mjs';
import fs from 'node:fs';
const root='https://koophelder-zoekmeting.ghdavelaar45.workers.dev/api/zoekmeting', origin='https://www.mijnkoophelder.nl';
const writes=[],env={ZOEKMETING:{writeDataPoint(x){writes.push(x)}}};
const req=(data,other={})=>new Request(root,{method:'POST',headers:{Origin:origin,'Content-Type':'application/json'},body:JSON.stringify(data),...other});
const good={bron:'producten',categorie:'Drones',resultaat:'gevonden'};
assert.equal((await worker.fetch(new Request(root),{})).status,503);
const handshake=await worker.fetch(new Request(root),env);
assert.equal(handshake.status,204);assert.equal(handshake.headers.get('X-KoopHelder-Zoekmeting'),'1');
assert.equal(handshake.headers.get('Access-Control-Allow-Origin'),origin);
assert.equal(handshake.headers.get('X-Robots-Tag'),'noindex');
const preflight=new Request(root,{method:'OPTIONS',headers:{Origin:origin,'Access-Control-Request-Method':'POST','Access-Control-Request-Headers':'content-type'}});
assert.equal((await worker.fetch(preflight,env)).status,204);
assert.equal((await worker.fetch(new Request(root,{method:'OPTIONS',headers:{Origin:'https://example.com','Access-Control-Request-Method':'POST','Access-Control-Request-Headers':'content-type'}}),env)).status,403);
assert.equal((await worker.fetch(req(good),env)).status,204);
assert.deepEqual(writes,[{blobs:['producten','Drones','gevonden'],doubles:[1],indexes:['producten']}]);
for(const data of [{...good,zoektekst:'privé'},{...good,categorie:'persoonlijke zoekopdracht'},{...good,resultaat:'anders'},{...good,bron:'anders'},null])assert.equal((await worker.fetch(req(data),env)).status,400);
assert.equal((await worker.fetch(req(good,{headers:{Origin:'https://example.com','Content-Type':'application/json'}}),env)).status,403);
assert.equal((await worker.fetch(req({...good,extra:'x'.repeat(300)}),env)).status,413);
assert.equal((await worker.fetch(new Request(root+'?query=tekst'),env)).status,404);
assert.equal(writes.length,1);
const js=fs.readFileSync('assets/kh-bezoekers.js','utf8');
assert.ok(js.includes(`const endpoint='${root}';`));
assert.equal((js.match(/fetch\(endpoint,/g)||[]).length,2);
assert.equal((js.match(/credentials:'omit'/g)||[]).length,2);
for(const name of fs.readdirSync('.').filter(n=>n.endsWith('.html'))){
 const html=fs.readFileSync(name,'utf8');
 const needsMeasurement=name==='index.html'||(html.includes('accessoires-catalog.js')&&html.includes('/assets/kh-bezoekers.js'));
 const csp=html.match(/<meta http-equiv="Content-Security-Policy" content="([^"]+)/)?.[1]||'';
 assert.equal(csp.includes(root),needsMeasurement,`${name}: only measured pages allow the exact endpoint`);
}
assert.ok(js.includes("JSON.stringify({bron,categorie,resultaat})"));
assert.ok(js.includes("r.headers.get('X-KoopHelder-Zoekmeting')==='1'"));
assert.ok(js.includes('if(!await service||eigenBezoek())return'));
console.log('Zoekmeting: handshake, toegestane categorieën, eigen bezoek en afwijzing van ongeldige payloads gecontroleerd.');

// Exercise the real click handler without sending any affiliate traffic.
import vm from 'node:vm';
import zlib from 'node:zlib';
class FakeElement {
 constructor(href){this.href=href;this.rel='sponsored noopener noreferrer';}
 closest(selector){return selector==='a[href]'?this:null;}
}
function browser(own){
 const handlers={},beacons=[];
 const sandbox={URL,Element:FakeElement,location:{pathname:'/'},localStorage:{getItem:k=>own&&k==='koophelder-eigen-bezoek-v1'?'1':null},document:{getElementById:()=>null,addEventListener:(name,fn)=>{handlers[name]=fn},createElement:()=>({setAttribute(){}}),body:{appendChild:x=>beacons.push(x)}},fetch:()=>{throw new Error('test must not make network requests')},setTimeout,clearTimeout};
 vm.runInNewContext(js,sandbox);
 return {beacons,click(href,event='click'){const link=new FakeElement(href);handlers[event]({target:link});return link.href;}};
}
const owner=browser(true),visitor=browser(false);
assert.equal(owner.beacons.length,0);assert.equal(visitor.beacons.length,1);
const ttShops=['expert','ep','hobo','yorcom','bax','audioshop'];
for(const shop of ttShops){
 const file=`data/${shop}/catalog-00.json.gz`,data=JSON.parse(zlib.gunzipSync(fs.readFileSync(file))),rows=Array.isArray(data)?data:data.rows||data.products;
 assert.ok(rows.length,shop);
 for(const row of rows.slice(0,20)){
  const href=row[8],original=new URL(href),ref=original.searchParams.get('tt');
  assert.equal(visitor.click(href),href,`${shop}: customer link unchanged`);
  for(const event of ['click','auxclick','contextmenu']){
   const marked=new URL(owner.click(href,event));
   assert.equal(marked.searchParams.get('tt'),ref+'kheigentest',`${shop}: ${event} test reference`);
   assert.equal(marked.origin,original.origin);assert.equal(marked.pathname,original.pathname);
   assert.equal(marked.searchParams.get('r'),original.searchParams.get('r'));
   assert.equal(owner.click(marked.href,event),marked.href,'idempotent reference');
  }
 }
}
const goodTT='https://www.expert.nl/tt/?tt=5515_12_518245_&r=%2F';
assert.equal(new URL(owner.click(goodTT)).searchParams.get('tt'),'5515_12_518245_kheigentest');
for(const bad of [goodTT.replace('518245','1'),goodTT.replace('5515','777'),goodTT.replace('www.expert.nl','www.expert.nl.evil.example'),goodTT.replace('/tt/','/else/'),goodTT.replace('https://','http://'),goodTT.replace('www.expert.nl','www.expert.nl:444'),goodTT+'&tt=duplicate',goodTT+'&r=https%3A%2F%2Fevil.example',goodTT.replace('r=%2F','r=https%3A%2F%2Fevil.example')])assert.equal(owner.click(bad),bad,'untouched unrecognized link');
const awinUrl='https://www.awin1.com/pclick.php?p=123&a=3124230&m=85161&clickref=original';
assert.equal(new URL(owner.click(awinUrl)).searchParams.get('clickref'),'kh_eigen_test');
assert.equal(visitor.click(awinUrl),awinUrl);
console.log('Eigen testkliks: zes TradeTracker-winkels, Awin, ongewijzigde klantlinks, veilige doelen en geen echte affiliate-verzoeken gecontroleerd.');
