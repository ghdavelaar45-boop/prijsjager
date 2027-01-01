"""Compare consecutive audited affiliate catalogues; never infer a sale from a list price."""
import argparse, gzip, hashlib, json, math, re
from datetime import datetime, timedelta, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
from catalog_registry import SHOP_IDS
SHOPS = SHOP_IDS
SPECIAL = re.compile(r'\b(?:buitenkans|outlet|refurbished|tweedehands|open.box|demomodel|showroommodel|used|second.hand|b.stock|retourproduct)\b', re.I)

def stamp(s):
    d = datetime.fromisoformat(s.replace('Z','+00:00'))
    if d.tzinfo is None: raise ValueError('Missing timezone')
    return d

def snapshot(root, *, allow_missing=False):
    result = {}
    for shop in SHOPS:
        try:
            folder = root/shop
            m = json.loads((folder/'manifest.json').read_text())
            stamp(m['fetchedAt'])
            rows = {}
            parts = m['files']
            if not isinstance(parts, list) or not parts:
                raise ValueError('Missing catalog parts')
            names = set()
            count = 0
            for part in parts:
                name = part['file']
                if not re.fullmatch(r'catalog-\d{2}\.json\.gz', name) or name in names:
                    raise ValueError('Invalid catalog part')
                names.add(name)
                raw = (folder/name).read_bytes()
                if hashlib.sha256(raw).hexdigest() != part['sha256']:
                    raise ValueError('Catalog part checksum mismatch')
                products = json.loads(gzip.decompress(raw))
                if not isinstance(products, list) or len(products) != part['count']:
                    raise ValueError('Incomplete catalog part')
                count += len(products)
                for r in products:
                    title, brand, category, image, ident, price, shipping, stock = r[:8]
                    if (stock is True and type(price) in (int,float) and math.isfinite(price)
                        and 0 < price <= 1000000 and image and len(title)<=250
                        and not SPECIAL.search(' '.join((title,category)))):
                        rows[ident] = [title,brand,category,round(price*100)]
            if count != m['count']:
                raise ValueError('Catalog count mismatch')
            result[shop] = {'fetchedAt':m['fetchedAt'],'rows':rows}
        except (OSError, EOFError, ValueError, KeyError, TypeError, AttributeError):
            if not allow_missing:
                raise
            # Only the historical comparison baseline may be absent. A newly
            # downloaded catalog still has to pass the strict audit.
            print(f'{shop}: no valid historical baseline; no price drops inferred for this shop.')
    return result

def calculate(old,new,previous,now):
    prior = {(x['shop'],x['id']):x for x in previous.get('drops',[])}
    drops = []
    for shop in SHOPS:
        b = new[shop]
        if shop not in old: continue
        a = old[shop]
        old_at,new_at = stamp(a['fetchedAt']),stamp(b['fetchedAt'])
        if not timedelta(0)<=now-new_at<=timedelta(hours=48): continue
        candidates = []
        for ident,row in b['rows'].items():
            before = a['rows'].get(ident)
            if not before or before[:3]!=row[:3]: continue
            current = row[3]
            existing = prior.get((shop,ident))
            ref,ref_at = before[3],a['fetchedAt']
            if existing and existing['title']==row[0] and existing['currentCents']>=current and stamp(existing['referenceAt'])<new_at and now-stamp(existing['referenceAt'])<=timedelta(days=7):
                if existing['previousCents']>ref:
                    ref,ref_at = existing['previousCents'],existing['referenceAt']
            if new_at<=stamp(ref_at) or now-stamp(ref_at)>timedelta(days=7): continue
            if ref-current<100 or (ref-current)*100<ref*2: continue
            candidates.append(dict(shop=shop,id=ident,title=row[0],previousCents=ref,currentCents=current,referenceAt=ref_at,checkedAt=b['fetchedAt']))
        candidates.sort(key=lambda x: (-(x['previousCents']-x['currentCents'])/x['previousCents'],x['id']))
        drops.extend(candidates[:3])
    return {'schema':1,'drops':drops}

def main():
    parser=argparse.ArgumentParser()
    parser.add_argument('mode',choices=['capture','compare'])
    parser.add_argument('snapshot',type=Path)
    args=parser.parse_args()
    current=snapshot(ROOT/'data', allow_missing=args.mode=='capture')
    if args.mode=='capture':
        args.snapshot.write_text(json.dumps(current,ensure_ascii=False,separators=(',',':')))
        return
    path=ROOT/'data'/'prijsdalingen.json'
    previous=json.loads(path.read_text()) if path.exists() else {'drops':[]}
    result=calculate(json.loads(args.snapshot.read_text()),current,previous,datetime.now(timezone.utc))
    path.write_text(json.dumps(result,ensure_ascii=False,separators=(',',':'))+'\n')
    print(f"Compared all {len(SHOPS)} shops: {len(result['drops'])} measured price drops selected")

if __name__=='__main__': main()
