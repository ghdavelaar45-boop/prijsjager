'use strict';
(() => {
  // Bezoekersstatistieken zonder extra cookies. Alleen de beheerder kan zich per browser uitsluiten.
  const key='koophelder-eigen-bezoek-v1';
  function eigenBezoek(){try{return localStorage.getItem(key)==='1'}catch{return false}}
  const control=document.getElementById('kh-beheer-statistieken');
  if(control){
    const status=document.getElementById('kh-beheer-status');
    const uit=document.getElementById('kh-uitsluiten');
    const aan=document.getElementById('kh-meetellen');
    const toon=()=>{const eigen=eigenBezoek();status.textContent=eigen?'Deze browser is uitgesloten van nieuwe Cloudflare-bezoekmetingen.':'Deze browser wordt bij gewone websitebezoeken meegeteld.';uit.disabled=eigen;aan.disabled=!eigen};
    uit.addEventListener('click',()=>{try{localStorage.setItem(key,'1')}catch{status.textContent='Opslaan in deze browser is geblokkeerd.';return}toon()});
    aan.addEventListener('click',()=>{try{localStorage.removeItem(key)}catch{status.textContent='Browserinstelling kon niet worden veranderd.';return}toon()});
    toon();
    return;
  }
  if(!eigenBezoek()){
    const script=document.createElement('script');
    script.type='module';
    script.src='https://static.cloudflareinsights.com/beacon.min.js';
    script.setAttribute('data-cf-beacon',JSON.stringify({token:'a68784352ffc4a6c88bf4e51f4404e21',spa:true}));
    document.body.appendChild(script);
  }
  // The endpoint is optional: never send search data until the exact service handshake succeeds.
  const endpoint='https://koophelder-zoekmeting.ghdavelaar45.workers.dev/api/zoekmeting';
  const groups=new Set(['Smartphones','Laptops','Monitoren','Tablets','Smartwatches','Drones','Camera’s','Beeld & Geluid','Televisies','Audio','Keukenapparatuur','Elektronica','Accessoires','Huishouden','Alles']);
  let service, pending, lastTime=0;
  async function measure(bron,categorie,resultaat){
    if(eigenBezoek()||!['gevonden','geen-resultaat'].includes(resultaat))return;
    if(Date.now()-lastTime<1500)return;lastTime=Date.now();
    categorie=groups.has(categorie)?categorie:'Alles';
    try{
      service??=fetch(endpoint,{cache:'no-store',credentials:'omit',referrerPolicy:'no-referrer'}).then(r=>r.status===204&&r.headers.get('X-KoopHelder-Zoekmeting')==='1').catch(()=>false);
      if(!await service||eigenBezoek())return;
      await fetch(endpoint,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({bron,categorie,resultaat}),keepalive:true,credentials:'omit',referrerPolicy:'no-referrer'});
    }catch{}
  }
  document.addEventListener('koophelder:main-zoek',e=>measure('producten',e.detail?.categorie,e.detail?.resultaat));
  document.addEventListener('koophelder:catalog-zoek',e=>{
    clearTimeout(pending);const resultaat=e.detail?.resultaat;
    pending=setTimeout(()=>measure('winkelcatalogus',location.pathname==='/accessoires.html'?'Accessoires':'Alles',resultaat),1500);
  });
  // Only the owner's opted-out browser tags its own links; normal visitor links never change here.
  // TradeTracker's official link generator places the reference in the fourth tt segment.
  const ttRoutes={
    'www.expert.nl':['/tt/','5515'],
    'www.ep.nl':['/trade/','16964','ep.nl'],
    'www.hobo.nl':['/tradetracker-redirect/','37535'],
    'www.yorcom.nl':['/shopping/','4837'],
    'www.bax-shop.nl':['/tradetracker/','1687'],
    'www.audioshop.nl':['/website/Includes/TradeTracker/index.php','20790']
  };
  function ownTradeTracker(u){
    const route=ttRoutes[u.hostname],q=u.searchParams;
    if(!route||u.port||u.pathname!==route[0]||q.getAll('tt').length!==1||q.getAll('r').length!==1)return false;
    const parts=q.get('tt').match(/^(\d+)_(\d+)_518245_[A-Za-z0-9._-]*$/);
    if(!parts||parts[1]!==route[1])return false;
    try{
      const target=new URL(q.get('r'),u.origin);
      if(target.protocol!=='https:'||target.username||target.password||target.port||![u.hostname,...route.slice(2)].includes(target.hostname))return false;
    }catch{return false}
    q.set('tt',parts[1]+'_'+parts[2]+'_518245_kheigentest');
    return true;
  }
  // Eigen testklikken blijven in beide netwerken herkenbaar; ruwe totalen worden niet gewijzigd.
  function markOwnClick(event){
    if(!eigenBezoek())return;
    const target=event.target;
    const link=target instanceof Element?target.closest('a[href]'):null;
    if(!link)return;
    let u;try{u=new URL(link.href)}catch{return}
    if(u.protocol!=='https:'||u.username||u.password)return;
    if(ownTradeTracker(u)){
      link.href=u.href;
    }else if(u.hostname==='www.awin1.com'&&['/pclick.php','/cread.php'].includes(u.pathname)&&(u.searchParams.get('a')==='3124230'||u.searchParams.get('awinaffid')==='3124230')){
      u.searchParams.set('clickref','kh_eigen_test');link.href=u.href;
    }else if(['coolblue.nl','www.coolblue.nl'].includes(u.hostname)){
      const a=new URL('https://www.awin1.com/cread.php');
      a.searchParams.set('awinmid','85161');
      a.searchParams.set('awinaffid','3124230');
      a.searchParams.set('ued',u.href);
      a.searchParams.set('clickref','kh_eigen_test');
      link.href=a.href;
      link.rel='sponsored noopener noreferrer';
    }
  }
  for(const name of ['click','auxclick','contextmenu'])document.addEventListener(name,markOwnClick,true);
})();
