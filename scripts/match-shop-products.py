"""Match new, single products using validated GTINs; never guess from titles."""
import re,json,unicodedata
from collections import defaultdict
from urllib.parse import urlsplit,parse_qs

def gtin(value):
 value=str(value or '').strip()
 if not re.fullmatch(r'\d{8}|\d{12,14}',value) or len(set(value))==1:return None
 digits=list(map(int,value))
 if (sum(n*(3 if i%2==0 else 1) for i,n in enumerate(reversed(digits[:-1])))+digits[-1])%10:return None
 return value.zfill(14)

def brand(value):
 return re.sub(r'[^a-z0-9]','',unicodedata.normalize('NFKD',str(value)).encode('ascii','ignore').decode().lower())

def package_size(name):
 quantity=re.search(r'\b(?:set van\s+(\d+)|(\d+)\s*(?:stuks|[- ]pack))\b',name,re.I)
 if quantity:return int(quantity.group(1) or quantity.group(2))
 if re.search(r'\bper paar\b',name,re.I):return 2
 if re.search(r'\bper stuk\b',name,re.I):return 1
 if re.search(r'\bper set\b',name,re.I):return 'set'
 return None

# Merchant titles can contradict an otherwise valid EAN (for example one
# shop labels an iPhone green and another blue). Only explicit terminal colour
# words (also before explicit watch size or keyboard layout) are used as a veto,
# never as proof of product identity.
COLOR_ALIASES={
 'zwart':'black','black':'black','wit':'white','white':'white',
 'blauw':'blue','blue':'blue','groen':'green','green':'green',
 'rood':'red','red':'red','roze':'pink','pink':'pink',
 'zilver':'silver','silver':'silver','geel':'yellow','yellow':'yellow',
 'paars':'purple','purple':'purple','grijs':'gray','grey':'gray','gray':'gray',
 'beige':'beige','oranje':'orange','orange':'orange',
 'bruin':'brown','brown':'brown','goud':'gold','gold':'gold'}
COLOR_WORDS='|'.join(COLOR_ALIASES)
COLOR_SUFFIX=re.compile(r'\b((?:'+COLOR_WORDS+r')(?:\s*/\s*(?:'+COLOR_WORDS+r'))*)(?:\s+(?:4g|5g|lte|wifi|wi-fi|[1-9]\d?\s*mm|qwerty|azerty|qwertz)){0,2}\s*\)?\s*$',re.I)
def title_color(name):
 match=COLOR_SUFFIX.search(str(name or ''))
 return frozenset(COLOR_ALIASES[word.strip().lower()] for word in match.group(1).split('/')) if match else frozenset()

def build(feeds,configs,stamp,trade_link=None):
 groups=defaultdict(dict)
 for source,rows in feeds.items():
  for row in rows:
   name=row.get('product_name','')
   condition=str(row.get('condition') or '').strip().lower()
   if not condition and source=='dutchplaza':
    # Dutch Plaza describes its webshop assortment as new and original.
    # https://www.dutch-plaza.nl/service/about/
    if not re.search(r'\b(?:refurbished|tweedehands|used|open.box|tweedekans|demo|outlet|renewed)\b',name,re.I):
     condition='new'
   if condition not in {'new','nieuw','neu'}:continue
   if re.search(r'\bbundle\b|\bbundel\b|\bcombo\b|\bset met\b|\s\+\s',name,re.I):continue
   values={v for k in ['ean','product_GTIN','upc'] if (v:=gtin(row.get(k)))}
   if len(values)!=1:continue
   maker=brand(row.get('brand_name') or ('Acer' if source=='acer' else ''))
   if not maker or maker in {'overigemerken','unknown','generic'}:continue
   if source in configs:
    u=urlsplit(row.get('aw_deep_link',''));q=parse_qs(u.query)
    if u.scheme!='https' or u.netloc!='www.awin1.com' or u.path!='/pclick.php' or q.get('a')!=['3124230'] or q.get('m')!=[configs[source]['mid']]:continue
    pid=q.get('p',[''])[0]
   else:
    if not trade_link or not trade_link(row.get('url',''),source):continue
    pid=row.get('catalog_id','')
   if not pid.isdigit():continue
   key=(next(iter(values)),maker);groups[key][(source,pid)]={'source':source,'id':pid,'mpn':str(row.get('mpn') or '').strip().upper(),'package_size':package_size(name),'color':title_color(name)}
 out=[]
 for (code,maker),members in sorted(groups.items()):
  items=list(members.values());sources={x['source'] for x in items}
  # Ambiguous same-shop variants and conflicting manufacturer codes are not merged.
  if len(sources)<2 or len(sources)!=len(items):continue
  mpns={x['mpn'] for x in items if x['mpn']}
  if len(mpns)>1:continue
  # A shop may reuse a single item's barcode when selling a pair or set.
  if len({x['package_size'] for x in items})>1 or items[0]['package_size']=='set':continue
  # A conflicting explicit colour makes the entire group ambiguous.
  colors=[x['color'] for x in items if x['color']]
  if colors and not frozenset.intersection(*colors):continue
  out.append({'gtin':code,'brand':maker,'condition':'new','members':[[x['source'],x['id']] for x in sorted(items,key=lambda x:x['source'])]})
 return {'schema':1,'publisherId':'3124230','fetchedAt':stamp,'method':'validated-gtin-brand-new','groups':out}
