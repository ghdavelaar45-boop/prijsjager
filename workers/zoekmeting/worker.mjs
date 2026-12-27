// Same-origin, aggregate search-result counters. No search terms, device IDs or IP storage.
const ORIGIN='https://www.mijnkoophelder.nl';
const PATH='/api/zoekmeting';
const groups=new Set(['Smartphones','Laptops','Monitoren','Tablets','Smartwatches','Drones','Camera’s','Beeld & Geluid','Televisies','Audio','Keukenapparatuur','Elektronica','Accessoires','Huishouden','Alles']);
const outcomes=new Set(['gevonden','geen-resultaat']);
const respond=(status,headers={})=>new Response(null,{status,headers:{'Cache-Control':'no-store',...headers}});
export default {
 async fetch(request,env){
  const u=new URL(request.url);
  if(u.origin!==ORIGIN||u.pathname!==PATH||u.search)return respond(404);
  if(!env.ZOEKMETING||typeof env.ZOEKMETING.writeDataPoint!=='function')return respond(503);
  if(request.method==='GET')return respond(204,{'X-KoopHelder-Zoekmeting':'1'});
  if(request.method!=='POST')return respond(405,{'Allow':'GET, POST'});
  if(request.headers.get('Origin')!==ORIGIN||!/^application\/json(?:;|$)/i.test(request.headers.get('Content-Type')||''))return respond(403);
  let payload;
  try{
   const reader=request.body.getReader(), chunks=[];let n=0;
   while(true){const {done,value}=await reader.read();if(done)break;n+=value.byteLength;if(n>256){await reader.cancel();return respond(413)}chunks.push(value)}
   const bytes=new Uint8Array(n);let offset=0;for(const c of chunks){bytes.set(c,offset);offset+=c.byteLength}
   payload=JSON.parse(new TextDecoder().decode(bytes));
  }catch{return respond(400)}
  if(!payload||Object.keys(payload).sort().join(',')!=='bron,categorie,resultaat'||!['producten','winkelcatalogus'].includes(payload.bron)||!groups.has(payload.categorie)||!outcomes.has(payload.resultaat))return respond(400);
  try{env.ZOEKMETING.writeDataPoint({blobs:[payload.bron,payload.categorie,payload.resultaat],doubles:[1],indexes:[payload.bron]});return respond(204)}catch{return respond(503)}
 }
};
