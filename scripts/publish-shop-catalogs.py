"""Publish validated catalog files in one Git tree/commit, without overwriting concurrent edits."""
import base64,json,os,re,subprocess,sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from urllib.request import Request,urlopen
from urllib.error import HTTPError
from catalog_registry import SHOP_IDS
ROOT=Path(__file__).resolve().parents[1]

def obsolete_parts(tracked, expected):
 """Delete only generated, tracked segments not named by validated manifests."""
 generated=re.compile(r'data/('+'|'.join(SHOP_IDS)+r')/catalog-\d{2}\.json\.gz\Z')
 return sorted(path for path in set(tracked)-set(expected) if generated.fullmatch(path))

def main():
 repo=os.environ['GITHUB_REPOSITORY'];token=os.environ['GH_TOKEN'];api='https://api.github.com/repos/'+repo
 def call(path,payload=None,method=None):
  req=Request(api+path,data=json.dumps(payload).encode() if payload is not None else None,method=method or ('POST' if payload is not None else 'GET'),headers={'Authorization':'Bearer '+token,'Accept':'application/vnd.github+json','X-GitHub-Api-Version':'2022-11-28','Content-Type':'application/json'})
  with urlopen(req,timeout=60) as r:return json.load(r)
 data=ROOT/'data'
 manifests=[data/shop/'manifest.json' for shop in SHOP_IDS]
 files=[ROOT/'coolblue-prices.json',data/'product-matches.json',data/'prijsdalingen.json']
 for manifest in manifests:
  files.append(manifest)
  for part in json.loads(manifest.read_text())['files']:
   name=part['file']
   if not re.fullmatch(r'catalog-\d{2}\.json\.gz',name):raise ValueError('Invalid generated segment')
   files.append(manifest.parent/name)
 expected={p.relative_to(ROOT).as_posix() for p in files}
 tracked=subprocess.check_output(['git','ls-files','-z','--','data'],cwd=ROOT).decode().split('\0')
 obsolete=obsolete_parts(tracked,expected)
 if not obsolete and subprocess.run(['git','diff','--quiet','--','coolblue-prices.json','data'],cwd=ROOT).returncode==0 and not subprocess.check_output(['git','ls-files','--others','--exclude-standard','data'],cwd=ROOT).strip():print('Catalog data unchanged');return
 def blob(p):return {'path':str(p.relative_to(ROOT)),'mode':'100644','type':'blob','sha':call('/git/blobs',{'content':base64.b64encode(p.read_bytes()).decode(),'encoding':'base64'})['sha']}
 with ThreadPoolExecutor(max_workers=4) as pool:entries=list(pool.map(blob,files))
 # Git trees inherit all base paths unless explicitly removed. Without these
 # entries deleted/generated parts remain indefinitely on the published site.
 entries.extend({'path':path,'mode':'100644','type':'blob','sha':None} for path in obsolete)
 if obsolete:print('Removing '+str(len(obsolete))+' obsolete catalog segments')
 for attempt in range(3):
  head=call('/git/ref/heads/main')['object']['sha'];base=call('/git/commits/'+head)['tree']['sha'];tree=call('/git/trees',{'base_tree':base,'tree':entries})['sha'];commit=call('/git/commits',{'message':'Refresh shop catalogs, prices and photos','tree':tree,'parents':[head]})['sha']
  try:call('/git/refs/heads/main',{'sha':commit,'force':False},method='PATCH');break
  except HTTPError as e:
   if e.code!=422 or attempt==2:raise
 call('/pages/builds',{},method='POST');print('Published shop catalogs and requested website build')
if __name__=='__main__':
 try:main()
 except Exception as e:print('Publishing failed: '+type(e).__name__+'. Credentials and response bodies are not logged.',file=sys.stderr);raise SystemExit(1)



