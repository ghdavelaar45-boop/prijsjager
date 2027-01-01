import copy,gzip,importlib.util,json,unittest
from pathlib import Path
spec=importlib.util.spec_from_file_location('tt',Path(__file__).with_name('update-tradetracker-catalogs.py'));tt=importlib.util.module_from_spec(spec);spec.loader.exec_module(tt)
def feed(shop):
 campaign,fid,host,path=tt.SHOPS[shop]
 return {'products':[{'ID':str(i),'campaignID':int(campaign),'name':'Test '+str(i),'price':{'currency':'EUR','amount':99.5},'URL':'https://'+host+path+'?tt='+campaign+'_'+fid+'_518245_&r=https%3A%2F%2F'+host+'%2Fproduct%2F'+str(i),'images':['https://'+host+'/photo.jpg'],'properties':{'brand':['Test'],'stock':['2'] if shop=='audioshop' else ['ja'],'EAN':['4006381333931'] if shop=='audioshop' else [],'MPN':['TEST-'+str(i)] if shop=='audioshop' else [],'deliveryCosts':['0'],'categoryPath':['Computers > Laptops']}} for i in range(100)]}
class FeedTests(unittest.TestCase):
 def test_tracking_prices_images_and_safe_stable_ids(self):
  ids=set()
  for shop in tt.SHOPS:
   data=feed(shop);out=tt.build(data,shop,'2026-10-25T17:00:00Z');rows=json.loads(gzip.decompress(out['catalog-00.json.gz']));manifest=json.loads(out['manifest.json'])
   self.assertEqual(manifest['publisherId'],'518245');self.assertEqual(manifest['count'],100);self.assertEqual(rows[0][5:8],[99.5,0,True]);self.assertEqual(rows[0][2],'Laptops')
   self.assertTrue(all(int(r[4])<2**53 for r in rows));self.assertTrue(ids.isdisjoint(r[4] for r in rows));ids.update(r[4] for r in rows)
   self.assertEqual(out,tt.build(copy.deepcopy(data),shop,'2026-10-25T17:00:00Z'))
 def test_wrong_tracking_or_merchant_rejected(self):
  for shop in tt.SHOPS:
   for field,value in [('campaignID',1),('URL','https://evil.example/'),('URL',feed(shop)['products'][0]['URL'].replace('518245','1')),('URL',feed(shop)['products'][0]['URL'].replace('r=https%3A','r=http%3A'))]:
    data=feed(shop);data['products'][0][field]=value
    with self.subTest(shop=shop,field=field),self.assertRaises(ValueError):tt.build(data,shop)
 def test_unknown_stock_prices_and_untrusted_images(self):
  data=feed('hobo');p=data['products'][0];p['price']['amount']='NaN';p['images']=['https://www.hobo.nl.evil.example/photo.jpg'];p['properties']['stock']=['unknown'];p['properties']['deliveryCosts']=['unknown']
  rows=json.loads(gzip.decompress(tt.build(data,'hobo')['catalog-00.json.gz']));self.assertEqual(rows[0][3],'');self.assertEqual(rows[0][5:8],[None,None,False])
 def test_verified_missing_hobo_destinations_stay_out_of_catalog_and_matches(self):
  from urllib.parse import quote
  data=feed('hobo');p=data['products'][0];p['properties']['EAN']=['4006381333931']
  old=p['URL']
  target='https://www.hobo.nl/paradigm-persona-3f-blauw-luidspreker.html?trade-tracker'
  p['URL']=old.split('&r=')[0]+'&r='+quote(target,safe='')
  self.assertTrue(tt.unavailable_destination('hobo',p['URL']))
  self.assertFalse(tt.unavailable_destination('yorcom',p['URL']))
  out=tt.build(data,'hobo');manifest=json.loads(out['manifest.json'])
  self.assertEqual((manifest['count'],manifest['sourceCount'],manifest['quarantinedCount']),(99,100,1))
  self.assertNotIn(tt.catalog_id('hobo',p['ID']),[r[4] for r in json.loads(gzip.decompress(out['catalog-00.json.gz']))])
  self.assertEqual(list(tt.match_rows(data,'hobo')),[])
  p['URL']=old
  out=tt.build(data,'hobo');self.assertEqual(json.loads(out['manifest.json'])['count'],100)
  self.assertEqual(len(list(tt.match_rows(data,'hobo'))),1)
 def test_shared_variant_redirects_are_held_but_working_group_pages_are_retained(self):
  from urllib.parse import quote
  data=feed('hobo')
  bad=['/evergr-3-5m-rca.html','/goldeng-3-5m-rca.html','/audioquest-nrg-x2-v2-stroomkabel.html','/audioquest-nrg-y3-netsnoer.html','/audioquest-nrg-z3-netsnoer.html','/audioquest-pearl-optilink-optische-kabel.html']
  good=['/audioquest-blizzard-stroomkabel.html','/audioquest-carbon-aes-ebu-digitale-kabel.html','/audioquest-diamond-aes-ebu-digitale-kabel.html','/golden-gate-3-5mm-rca.html','/audioquest-nrg-y2-stroomkabel.html','/audioquest-nrg-z2-netsnoer.html','/audioquest-tower-3-5-mm-interlink.html']
  rows=data['products']
  for i,path in enumerate(bad*2+good):
   p=rows[i];p['properties']['EAN']=['4006381333931']
   p['URL']=p['URL'].split('&r=')[0]+'&r='+quote('https://www.hobo.nl'+path+'?trade-tracker',safe='')
   self.assertEqual(tt.unavailable_destination('hobo',p['URL']),i<12)
  out=tt.build(data,'hobo');manifest=json.loads(out['manifest.json'])
  self.assertEqual((manifest['count'],manifest['sourceCount'],manifest['quarantinedCount']),(88,100,12))
  self.assertEqual({row['catalog_id'] for row in tt.match_rows(data,'hobo')},{tt.catalog_id('hobo',p['ID']) for p in rows[12:19]})
 def test_incomplete_and_duplicate_feeds_rejected(self):
  with self.assertRaises(ValueError):tt.build({'products':[]},'hobo')
  data=feed('hobo');data['products'][1]['ID']=data['products'][0]['ID']
  with self.assertRaises(ValueError):tt.build(data,'hobo')
 def test_comparisons_include_regular_assortment_and_exclude_special_stock(self):
  for shop in tt.SHOPS:
   data=feed(shop)
   for p in data['products']:p['properties']['EAN']=[]
   regular,outlet,demo,used,uncategorized=[data['products'][i] for i in range(5)]
   for p in (regular,outlet,demo,used,uncategorized):
    p['properties']['EAN']=['4006381333931']
   regular['name']='Test stekkerdoos met 6 outlets'
   outlet['properties']['categoryPath']=['Computers > Outlet']
   demo['name']='Test demomodel'
   used['properties']['condition']=['used']
   uncategorized['properties'].pop('categoryPath')
   with self.subTest(shop=shop):
    rows=list(tt.match_rows(data,shop))
    self.assertEqual([row['catalog_id'] for row in rows],[tt.catalog_id(shop,regular['ID'])])
 def test_yorcom_rentals_excluded_from_catalog_and_matches(self):
  from urllib.parse import quote
  data=feed('yorcom');rows=data['products']
  for p in rows:p['properties']['EAN']=[]
  examples=[
   ('Epson scherm incl. 1 dag huur','RENTBEAMSCR16','Projectiescherm huren',True),
   ('Yorcom Chromebook incl. 3 dagen','RENTLAPTOP11','Laptop huren',True),
   ('Infocus beamer + 1 dag huur','RENTBEAMER40','Overige producten',True),
   ('Polycom IP conferentietelefoon','VOIPPLTC604','Voice over IP',False),
   ('Test product','PARENT10','Laptops',False),
   ('Test huurcontract scanner','SCANNER10','Laptops',False),
   ('Test product','RENTCOMPONENT','Laptops',False)]
  for i,(name,sku,category,hold) in enumerate(examples):
   p=rows[i];p['name']=name;p['properties']['categoryPath']=[category];p['properties']['EAN']=['4006381333931']
   p['URL']=p['URL'].split('&r=')[0]+'&r='+quote('https://www.yorcom.nl/artikel/test/'+sku+'/',safe='')
   self.assertEqual(tt.rental_hold('yorcom',p),hold)
   self.assertFalse(tt.rental_hold('expert',p))
  output=tt.build(data,'yorcom');manifest=json.loads(output['manifest.json'])
  self.assertEqual((manifest['count'],manifest['sourceCount'],manifest['quarantinedCount']),(97,100,3))
  included={r[4] for r in json.loads(gzip.decompress(output['catalog-00.json.gz']))}
  expected={tt.catalog_id('yorcom',p['ID']) for p in rows[3:7]}
  self.assertTrue(expected.issubset(included))
  self.assertTrue(included.isdisjoint(tt.catalog_id('yorcom',p['ID']) for p in rows[:3]))
  self.assertEqual({r['catalog_id'] for r in tt.match_rows(data,'yorcom')},expected)
 def test_ep_dishwasher_attachments_are_reclassified_not_removed(self):
  data=feed('ep')
  names=['A1DHFLEXH 4in1 Flex Holder','AEG A1DHCUTBAS Splitbare Bestekmand','AEG A9SZGB01 glazenrek','Miele G 7380 SCVi FF','AEG FFB64627ZW 6000 SatelliteClean Vaatwasser']
  for p,name in zip(data['products'],names):
   p['name']=name;p['properties']['brand']=['AEG' if 'Miele' not in name else 'Miele'];p['properties']['categoryPath']=['Witgoed > Vaatwasmachines']
  out=tt.build(data,'ep');rows={r[0]:r for r in json.loads(gzip.decompress(out['catalog-00.json.gz']))}
  self.assertEqual(len(rows),100)
  for i,name in enumerate(names):
   self.assertEqual(rows[name][2],'Vaatwasseraccessoires' if i<3 else 'Vaatwasmachines')
   self.assertEqual(rows[name][4],tt.catalog_id('ep',data['products'][i]['ID']))
   self.assertEqual(rows[name][5],99.5)
 def test_audioshop_quantity_and_quarantine(self):
  data=feed('audioshop');p=data['products'];p[0]['properties']['stock']=['21'];p[1]['properties']['stock']=['0'];p[2]['name']='Test 2ekans';p[3]['properties']['MPN']=[]
  out=tt.build(data,'audioshop');rows={r[4]:r for r in json.loads(gzip.decompress(out['catalog-00.json.gz']))};self.assertEqual(len(rows),98);self.assertTrue(rows[tt.catalog_id('audioshop',p[0]['ID'])][7]);self.assertFalse(rows[tt.catalog_id('audioshop',p[1]['ID'])][7]);self.assertNotIn(tt.catalog_id('audioshop',p[2]['ID']),rows);self.assertNotIn(tt.catalog_id('audioshop',p[3]['ID']),rows);self.assertEqual(len(list(tt.match_rows(data,'audioshop'))),97)
if __name__=='__main__':unittest.main()
