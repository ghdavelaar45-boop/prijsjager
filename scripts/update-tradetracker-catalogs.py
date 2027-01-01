"""Import the approved Dutch TradeTracker feeds; publish only validated product data."""
import argparse,gzip,hashlib,json,math,os,re,sys,socket
from urllib.error import HTTPError,URLError
from datetime import datetime,timezone
from pathlib import Path
from urllib.parse import urlsplit,parse_qs
from urllib.request import urlopen
from feed_retry import retry_download
ROOT=Path(__file__).resolve().parents[1]
MAX_FEED_BYTES=250_000_000
SHOPS={'audioshop':('20790','1687778','www.audioshop.nl','/website/Includes/TradeTracker/index.php'),'hobo':('37535','2232033','www.hobo.nl','/tradetracker-redirect/'),'yorcom':('4837','253916','www.yorcom.nl','/shopping/'),'ep':('16964', '1944992', 'www.ep.nl', '/trade/'),'expert':('5515', '254727', 'www.expert.nl', '/tt/'),'bax':('1687', '2090520', 'www.bax-shop.nl', '/tradetracker/')}
IMAGE_HOSTS={'ep': 'cdn.electronicpartner.io', 'expert': 'www.expert.nl', 'bax': 'static.bax-shop.nl'}
TARGET_HOSTS={'ep':{'www.ep.nl','ep.nl'}}
# These exact HOBO destination URLs were checked individually on 2026-12-29.
# Each redirected to the merchant's amnoroute search page rather than the
# advertised product. Hold only these paths, not the shop or other offers.
# A changed destination may return on the next import; remove an existing
# hold only after confirming the product page works again.
HOBO_UNAVAILABLE_PATHS=frozenset({
 # Six shared variant destinations checked on 2026-12-29; 23 offers.
 "/evergr-3-5m-rca.html",
 "/goldeng-3-5m-rca.html",
 "/audioquest-nrg-x2-v2-stroomkabel.html",
 "/audioquest-nrg-y3-netsnoer.html",
 "/audioquest-nrg-z3-netsnoer.html",
 "/audioquest-pearl-optilink-optische-kabel.html",
 "/audioquest-golden-gate-rca-1-0-meter-1.html",
 "/fezz-polo.html",
 "/fezz-socks-vacuum-tube-3640.html",
 "/fezz-socks-vacuum-tube-4046.html",
 "/fezz-t-shirt-big-calm.html",
 "/fezz-t-shirt-black.html",
 "/fezz-tracker-hat.html",
 "/fezz-winter-hat.html",
 "/paradigm-persona-3f-blauw-luidspreker.html",
 "/paradigm-persona-3f-wit-hoogglans-luidspreker.html",
 "/paradigm-persona-3f-zilver-luidspreker.html",
 "/paradigm-persona-3f-zwart-hoogglans-luidspreker.html",
 "/paradigm-persona-5f-blauw-luidspreker.html",
 "/paradigm-persona-5f-wit-hoogglans-luidspreker.html",
 "/paradigm-persona-5f-zilver-luidspreker.html",
 "/paradigm-persona-5f-zwart-hoogglans-luidspreker.html",
 "/paradigm-persona-7f-blauw-luidspreker.html",
 "/paradigm-persona-7f-wit-hoogglans-luidspreker.html",
 "/paradigm-persona-7f-zilver-luidspreker.html",
 "/paradigm-persona-7f-zwart-hoogglans-luidspreker.html",
 "/paradigm-persona-9h-blauw-luidspreker.html",
 "/paradigm-persona-9h-wit-hoogglans-luidspreker.html",
 "/paradigm-persona-9h-zilver-luidspreker.html",
 "/paradigm-persona-9h-zwart-hoogglans-luidspreker.html",
 "/paradigm-persona-b-blauw-luidspreker.html",
 "/paradigm-persona-b-wit-hoogglans-luidspreker.html",
 "/paradigm-persona-b-zilver-luidspreker.html",
 "/paradigm-persona-b-zwart-hoogglans-luidspreker.html",
 "/paradigm-persona-sub-blauw-subwoofer.html",
 "/paradigm-persona-sub-wit-hoogglans-subwoofer.html",
 "/paradigm-persona-sub-zilver-subwoofer.html",
 "/paradigm-persona-sub-zwart-hoogglans-subwoofer.html",
})
def unavailable_destination(shop,url):
 if shop not in {'hobo','audioshop'}:return False
 target=urlsplit(parse_qs(urlsplit(url).query).get('r',[''])[0])
 if shop=='audioshop':return target.scheme=='https' and target.netloc=='www.audioshop.nl' and target.path in {'/philips-she3705wt-00','/nedis-wafelijzer-750-w-zwart'}
 return target.scheme=='https' and target.netloc=='www.hobo.nl' and target.path in HOBO_UNAVAILABLE_PATHS

SPECIAL_STOCK=re.compile(
 r'\b(?:refurb(?:ished)?|tweedehands|tweedekans|gebruikt|used|renewed|outlet|buitenkans|'
 r'demo(?:[ -]?model)?|show(?:room)?[ -]?model|open[ -]?box|retour[ -]?deal|b[ -]?stock|occasion|verhuur)\b',re.I)
def money(v):
 try:
  n=float(v)
  return n if math.isfinite(n) and 0<=n<=1000000 else None
 except (ValueError,TypeError):return None
def prop(p,k,default=''):
 v=p.get('properties',{}).get(k,[])
 return str(v[0]).strip() if isinstance(v,list) and v else default
def valid_link(url,shop):
 campaign,fid,host,path=SHOPS[shop];u=urlsplit(url);q=parse_qs(u.query)
 if u.scheme!='https' or u.netloc!=host or u.path!=path or q.get('tt')!=[campaign+'_'+fid+'_518245_'] or len(q.get('r',[]))!=1:return False
 target=urlsplit(q.get('r',[''])[0])
 return target.scheme=='https' and target.netloc in TARGET_HOSTS.get(shop,{host}) and not target.username and not target.password
def yorcom_rental(name,url,*categories):
 # The Yorcom rental offers use a dedicated RENT article number AND explicit
 # rental wording. Do not confuse words like conferentietelefoon with RENT.
 target=urlsplit(parse_qs(urlsplit(url).query).get('r',[''])[0])
 sku=target.path.rstrip('/').rsplit('/',1)[-1]
 return (target.scheme=='https' and target.netloc=='www.yorcom.nl'
         and bool(re.fullmatch(r'RENT[A-Z0-9]+',sku,re.I))
         and any(re.search(r'\b(?:huur|huren|verhuur)\b',label,re.I) for label in (name,*categories)))
def rental_hold(shop,p):
 return shop=='yorcom' and yorcom_rental(p['name'],p['URL'],prop(p,'categoryPath'),prop(p,'subcategories'))
def audioshop_stock(p):
 stock=prop(p,'stock')
 return bool(re.fullmatch(r'\d+',stock) and int(stock)>0)
def audioshop_hold(p):
 # Hold incomplete identities and special stock from every view.
 # Two Audioshop destinations are held after repeated 503 responses, until rechecked.
 labels=[p['name'],prop(p,'categoryPath'),prop(p,'condition')]
 ean=prop(p,'EAN')
 return (not re.fullmatch(r'\d{8}|\d{12,14}',ean) or not any(ean) or sum(int(d)*(3 if i%2 else 1) for i,d in enumerate(reversed(ean)))%10
         or not prop(p,'brand') or not prop(p,'MPN')
         or any(SPECIAL_STOCK.search(label) or re.search(r'\b2e\s*kans\b',label,re.I) for label in labels)
         or (prop(p,'condition').lower() not in {'','new','nieuw','neu'}))
def audioshop_category(p,category):
 t=prop(p,'type').lower()
 name=p['name'].lower()
 if 'kabels/stekkers/converters'==t:return 'Audiokabels en adapters'
 if t=='losse speaker':return 'Luidsprekeronderdelen'
 if any(s in t for s in ('accessoires','spike','onderhoudsmiddelen','bescherming','batterij')):return 'Audioaccessoires'
 if 'switcher' in name or 'uitbreidings' in name:return 'Audioaccessoires'
 if category=='Accessoires':return 'Audioaccessoires'
 if category=='Versterkers & Receivers':return 'Versterkers'
 if category=='HiFi' and 'platenspeler' in name:return 'Platenspelers'
 return category
def ep_category(name,brand,category):
 # EP puts these three exact AEG add-ons in the complete dishwasher group.
 # Preserve the product, price, URL and ID; correct only the known product type.
 if (category.lower()=='vaatwasmachines' and brand.lower()=='aeg'
     and re.search(r'\b(?:A1DHFLEXH|A1DHCUTBAS|A9SZGB01)\b',name,re.I)):
  return 'Vaatwasseraccessoires'
 return category
def catalog_id(shop,product_id):
 return str(1000000000000000+int(hashlib.sha256((shop+':'+str(product_id)).encode()).hexdigest()[:12],16))

def match_rows(data,shop):
 for p in data['products']:
  ean=prop(p,'EAN')
  brand=prop(p,'brand')
  if not ean or not brand:continue
  if shop=='audioshop' and (audioshop_hold(p) or not audioshop_stock(p)):continue
  url=p['URL']
  if unavailable_destination(shop,url) or rental_hold(shop,p):continue
  target=urlsplit(parse_qs(urlsplit(url).query).get('r',[''])[0])
  category=prop(p,'categoryPath')
  subcategory=prop(p,'subcategories')
  # These feeds omit condition for their regular assortment. Special stock is
  # labelled in the listing or shop category and must stay out of comparisons.
  labels=(p['name'],category,subcategory,prop(p,'extraInfo'),target.path)
  if any(SPECIAL_STOCK.search(label) for label in labels):continue
  condition=prop(p,'condition').lower()
  if condition and condition not in {'new','nieuw','neu'}:continue
  if not condition and not (category or subcategory):continue
  yield {'condition':'new','product_name':p['name'],'brand_name':brand,'ean':ean,
         'catalog_id':catalog_id(shop,p['ID']),'url':url}

def build(data,shop,stamp=None):
 campaign,fid,host,path=SHOPS[shop];products=data.get('products');items=[];seen=set();held=0
 if not isinstance(products,list) or not 100<=len(products)<=100000:raise ValueError('Incomplete feed')
 for p in products:
  if str(p.get('campaignID'))!=campaign or not valid_link(p.get('URL',''),shop):raise ValueError('Unexpected product identity or tracking link')
  pid=catalog_id(shop,p['ID'])
  if pid in seen:raise ValueError('Duplicate product identity')
  seen.add(pid)
  if unavailable_destination(shop,p['URL']) or rental_hold(shop,p) or (shop=='audioshop' and audioshop_hold(p)):
   held+=1;continue
  image=''
  for candidate in p.get('images',[])+[prop(p,'imageURL_large')]:
   u=urlsplit(candidate)
   if u.scheme=='https' and u.netloc==IMAGE_HOSTS.get(shop,host) and not u.username and not u.password:image=candidate;break
  price=money(p.get('price',{}).get('amount')) if p.get('price',{}).get('currency')=='EUR' else None
  if price==0:price=None
  category=prop(p,'categoryPath') or prop(p,'subcategories') or 'Overige producten'
  # Merchant category paths retain actual product types rather than guessed specifications.
  category=next((part.strip() for part in reversed(re.split(r'\s*[>|/]\s*',category)) if part.strip()),'Overige producten')
  stock=prop(p,'stock').lower() in {'ja','yes','1','in stock','op voorraad','true'}
  if shop=='audioshop':
   stock=audioshop_stock(p);category=audioshop_category(p,category)
  if shop=='ep':category=ep_category(p['name'],prop(p,'brand'),category)
  items.append([str(p.get('name','')).strip(),prop(p,'brand','Overige merken'),category,image,pid,price,money(prop(p,'deliveryCosts_NL') or prop(p,'deliveryCosts')),stock,p['URL']])
 if any(not p[0] for p in items):raise ValueError('Missing product name')
 items.sort(key=lambda p:p[0].casefold());out={};files=[]
 chunk_size=5000 if shop=='bax' else 1000
 for start in range(0,len(items),chunk_size):
  raw=gzip.compress(json.dumps(items[start:start+chunk_size],ensure_ascii=False,separators=(',',':')).encode(),mtime=0);name='catalog-'+str(start//chunk_size).zfill(2)+'.json.gz';out[name]=raw;files.append({'file':name,'count':len(items[start:start+chunk_size]),'sha256':hashlib.sha256(raw).hexdigest()})
 stamp=stamp or datetime.now(timezone.utc).isoformat()
 manifest={'schema':2,'network':'tradetracker','merchantId':campaign,'publisherId':'518245','fetchedAt':stamp,'maxAgeHours':48,'count':len(items),'withPrices':sum(p[5] is not None for p in items),'withImages':sum(bool(p[3]) for p in items),'files':files}
 if held:manifest.update(sourceCount=len(products),quarantinedCount=held)
 out['manifest.json']=json.dumps(manifest,separators=(',',':')).encode()
 return out
def download_feed(fid):
 def attempt():
  with urlopen('https://pf.tradetracker.net/?aid=518245&encoding=utf-8&type=json&fid='+fid+'&categoryType=2&additionalType=2',timeout=90) as r:
   return r.read(MAX_FEED_BYTES+1)
 return retry_download(attempt, 'TradeTracker')

def main():
 ap=argparse.ArgumentParser()
 for shop in SHOPS:ap.add_argument('--'+shop+'-file',dest=shop+'_file')
 ap.add_argument('--match-file');a=ap.parse_args();pending={};matches={};stamp=os.environ.get('KOOPHELDER_CATALOG_STAMP') or datetime.now(timezone.utc).isoformat()
 for shop,(_,fid,_,_) in SHOPS.items():
  local=getattr(a,shop+'_file')
  try:
   if local:raw=Path(local).read_bytes()
   else:raw=download_feed(fid)
   if len(raw)>MAX_FEED_BYTES:raise ValueError('Feed too large')
   data=json.loads(raw);pending[shop]=build(data,shop,stamp)
   if a.match_file:matches[shop]=list(match_rows(data,shop))
  except (TimeoutError,socket.timeout,URLError,HTTPError) as exc:
   # A temporary TradeTracker outage must not prevent fresh Awin catalogs.
   # Keep the previous validated shop catalog; do not use stale matching rows.
   print('TradeTracker '+shop+' unavailable ('+type(exc).__name__+'); retaining existing catalog and continuing.',file=sys.stderr)
 for shop,outputs in pending.items():
  target=ROOT/'data'/shop;target.mkdir(parents=True,exist_ok=True)
  for name,raw in outputs.items():(target/name).write_bytes(raw)
  for p in target.glob('catalog-*.json.gz'):
   if p.name not in outputs:p.unlink()
  m=json.loads(outputs['manifest.json']);print(shop+': '+str(m['count'])+' products, '+str(m['withPrices'])+' prices, '+str(m['withImages'])+' photos'+('; '+str(m.get('quarantinedCount',0))+' held (quality validation)' if m.get('quarantinedCount') else ''))
 if a.match_file:Path(a.match_file).write_text(json.dumps(matches))
if __name__=='__main__':main()
