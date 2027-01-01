import importlib.util,csv,io,gzip,json,unittest
from pathlib import Path
p=Path(__file__).with_name('update-shop-catalogs.py');spec=importlib.util.spec_from_file_location('shops',p);shops=importlib.util.module_from_spec(spec);spec.loader.exec_module(shops)
ROW={'merchant_id':'8261','product_name':'Example phone cover','aw_deep_link':'https://www.awin1.com/pclick.php?p=123&a=3124230&m=8261','merchant_image_url':'https://www.smartphonehoesjes.nl/media/a.jpg','search_price':'12.50','delivery_cost':'0','currency':'EUR','in_stock':'1','brand_name':'Example','merchant_category':'Phone Cover'}
def feed(row):
 s=io.StringIO();w=csv.DictWriter(s,fieldnames=list(row));w.writeheader()
 for i in range(100):w.writerow({**row,'aw_deep_link':row['aw_deep_link'].replace('p=123','p='+str(i))})
 return gzip.compress(s.getvalue().encode())
def rows(result):return json.loads(gzip.decompress(result['catalog-00.json.gz']))
class CatalogTests(unittest.TestCase):
 def test_conflicting_duplicate_ids_are_rejected(self):
  products=[{**ROW,'aw_deep_link':ROW['aw_deep_link'].replace('p=123','p='+str(i))} for i in range(100)]
  self.assertEqual(len(rows(shops.build(products+[products[0]],'smartphonehoesjes'))),100)
  for change in [{'product_name':'Different phone model'},{'brand_name':'Different brand'}]:
   with self.subTest(change=change),self.assertRaisesRegex(ValueError,'Conflicting product identity'):
    shops.build(products+[{**products[0],**change}],'smartphonehoesjes')
  with self.assertRaisesRegex(ValueError,'Missing product name'):
   shops.build([{**products[0],'product_name':' '}]+products[1:],'smartphonehoesjes')
 def test_duplicate_same_id_can_restore_only_missing_approved_photo(self):
  products=[{**ROW,'aw_deep_link':ROW['aw_deep_link'].replace('p=123','p='+str(i))} for i in range(100)]
  first={**products[0],'merchant_image_url':''}
  later={**products[0],'search_price':'99','merchant_image_url':'https://www.smartphonehoesjes.nl/media/recovered.jpg'}
  result=shops.build([first]+products[1:]+[later],'smartphonehoesjes')
  row=next(r for r in rows(result) if r[4]=='0')
  self.assertEqual(row[3],later['merchant_image_url']);self.assertEqual(row[5],12.5)
  self.assertEqual(json.loads(result['manifest.json'])['withImages'],100)
  for bad in ['https://evil.example/a.jpg','http://www.smartphonehoesjes.nl/a.jpg']:
   row=next(r for r in rows(shops.build([first]+products[1:]+[{**later,'merchant_image_url':bad}],'smartphonehoesjes')) if r[4]=='0')
   self.assertEqual(row[3],'')
  row=next(r for r in rows(shops.build(products+[later],'smartphonehoesjes')) if r[4]=='0')
  self.assertEqual(row[3],ROW['merchant_image_url'])
 def test_price_and_official_photo(self):
  result=shops.build(feed(ROW),'smartphonehoesjes','2026-10-22T10:00:00+00:00');r=rows(result);self.assertEqual(r[0][5],12.5);self.assertEqual(r[0][6],0);self.assertTrue(r[0][7]);self.assertEqual(json.loads(result['manifest.json'])['schema'],2)
 def test_unsafe_images_removed(self):
  for url in ['https://www.smartphonehoesjes.nl.evil.com/a','javascript:alert(1)','http://www.smartphonehoesjes.nl/media/a.jpg','https://user@www.smartphonehoesjes.nl/a']:
   with self.subTest(url=url):self.assertEqual(rows(shops.build(feed({**ROW,'merchant_image_url':url}),'smartphonehoesjes'))[0][3],'')
 def test_wrong_shop_and_tracking_rejected(self):
  for change in [{'merchant_id':'2'},{'aw_deep_link':'https://evil.example/?p=123'}]:
   with self.subTest(change=change),self.assertRaises(ValueError):shops.build(feed({**ROW,**change}),'smartphonehoesjes')
 def test_invalid_prices_hidden(self):
  for price in ['NaN','Infinity','-1','0','']:
   with self.subTest(price=price):self.assertIsNone(rows(shops.build(feed({**ROW,'search_price':price}),'smartphonehoesjes'))[0][5])
 def test_source_url_scoped_to_official_feed(self):
  base='https://productdata.awin.com/datafeed/download/apikey/example/fid/96636/columns/product_name/format/csv/compression/gzip/'
  self.assertIn('/fid/20671/',shops.feed_url(base,'smartphonehoesjes'));self.assertIn('/fid/96636/',shops.feed_url(base,'coolblue'))
  for bad in ['https://evil.example/a','http://productdata.awin.com/a','https://productdata.awin.com@evil.example/a']:
   with self.assertRaises(ValueError):shops.feed_url(bad,'coolblue')
class AcerCatalogTests(unittest.TestCase):
 def test_acer_prices_photos_and_tracking(self):
  row={**ROW,'merchant_id':'17133','brand_name':'Acer','merchant_image_url':'https://static2-ecemea.acer.com/media/catalog/product/laptop.jpg','merchant_category':'Laptops','aw_deep_link':'https://www.awin1.com/pclick.php?p=123&a=3124230&m=17133'}
  result=shops.build(feed(row),'acer');r=rows(result)
  self.assertEqual(r[0][1],'Acer');self.assertEqual(r[0][3],row['merchant_image_url']);self.assertEqual(r[0][5],12.5)
  self.assertEqual(json.loads(result['manifest.json'])['merchantId'],'17133')
  for change in [{'aw_deep_link':row['aw_deep_link'].replace('a=3124230','a=1')},{'aw_deep_link':row['aw_deep_link'].replace('m=17133','m=85161')}]:
   with self.assertRaises(ValueError):shops.build(feed({**row,**change}),'acer')
  unsafe={**row,'merchant_image_url':'https://store.acer.com.evil.example/media/laptop.jpg'}
  self.assertEqual(rows(shops.build(feed(unsafe),'acer'))[0][3],'')
 def test_acer_feed_is_separate_from_coolblue(self):
  base='https://productdata.awin.com/datafeed/download/apikey/example/fid/96636/columns/product_name/format/csv/compression/gzip/'
  self.assertIn('/fid/36289/',shops.feed_url(base,'acer'))
 def test_promotions_are_not_product_types(self):
  self.assertEqual(shops.acer_type({'product_name':'Acer Aspire 14 Laptop','merchant_category':'10% OFF PROMO'}),'Laptops')
  self.assertEqual(shops.acer_type({'product_name':'4 jaar garantie Laptop','merchant_category':'Accessories'}),'Accessoires')
  self.assertEqual(shops.acer_type({'product_name':'Acer Home Entertainment H5386BDi','merchant_category':'Peripherals'}),'Projectoren')
class LGCatalogTests(unittest.TestCase):
 def test_lg_product_categories(self):
  examples={
   '11/6kg Was‑droogcombinatie Wit - HPWD116A':'Wasmachines',
   'LG WashTower 12/10 kg | Dual Inverter HeatPump':'Wasmachines',
   '185cm Styler Stoomkast met Inverter Warmtepomp':'Kledingverzorging',
   '324L Vriezer Wit':'Vriezers',
   '375L Koel‑vriescombinatie Zwart':'Koelkasten',
   'LG 29" UltraWide IPS Display':'Monitoren',
   '27US500 - 27US500-W | LG NL':'Monitoren',
   '32U701B-B combineert een groot scherm':'Monitoren',
   'LG Sound Suite H7 + Sound Suite M5 x2':'Audio',
   'LG Sound Suite W7 Wireless Subwoofer':'Audio',
   'Sound Suite M5 speakerstandaard FS-M51':'Accessoires',
   'Beschermhoes met Stand voor StanbyME 2':'Accessoires',
   'LG Waterfilter FSS-002':'Accessoires',
   'LG MR25GB':'Accessoires',
   'One-Click Standaard voor StanbyME 2 - HS25XA':'Accessoires',
   'LG OLED Smart TV':'Televisies',
   'LG Warmtepomp droger':'Drogers',
   'LG Airco warmtepomp':'Klimaatbeheersing',
  }
  for name,expected in examples.items():
   with self.subTest(name=name):self.assertEqual(shops.lg_type({'product_name':name}),expected)
 def test_active_lg_feed_and_tracking(self):
  listing=b'Advertiser ID,Membership Status,Datafeed Format,Feed ID\n104943,active,Awin,54321\n104943,inactive,Awin,99999\n'
  self.assertEqual(shops.active_feed_ids(listing,'104943'),['54321'])
  row={**ROW,'merchant_id':'104943','brand_name':'LG','merchant_image_url':'https://www.lg.com/content/dam/example.jpg','merchant_category':'TV','aw_deep_link':'https://www.awin1.com/pclick.php?p=123&a=3124230&m=104943'}
  result=shops.build(feed(row),'lg');product=rows(result)[0]
  self.assertEqual(product[1],'LG');self.assertEqual(product[3],row['merchant_image_url'])
  self.assertEqual(json.loads(result['manifest.json'])['merchantId'],'104943')
class MobielCatalogTests(unittest.TestCase):
 def test_only_active_awin_feeds_for_mobiel(self):
  listing=b'Advertiser ID,Membership Status,Datafeed Format,Feed ID\n8373,active,Awin,12345\n8373,active,Google,23456\n8373,inactive,Awin,34567\n79532,active,Awin,45678\n'
  self.assertEqual(shops.mobiel_feed_ids(listing),['12345'])

 def test_only_loose_phones_are_published(self):
  row={**ROW,'merchant_id':'8373','product_name':'Samsung Galaxy S26 256 GB',
       'merchant_deep_link':'https://www.mobiel.nl/smartphone/samsung/galaxy-s26/los-toestel',
       'aw_deep_link':'https://www.awin1.com/pclick.php?p=123&a=3124230&m=8373',
       'merchant_image_url':'https://mobiel-product.imgix.net/example.jpg'}
  products=rows(shops.build(feed(row),'mobielnl'))
  self.assertEqual(products[0][2:4],['Smartphones',row['merchant_image_url']])
  for destination in ('https://www.mobiel.nl/abonnement/samsung/galaxy-s26','https://mobiel.nl.evil.example/smartphone/samsung/galaxy-s26/los-toestel'):
   with self.subTest(destination=destination),self.assertRaisesRegex(ValueError,'Incomplete feed'):
    shops.build(feed({**row,'merchant_deep_link':destination}),'mobielnl')
  with self.assertRaisesRegex(ValueError,'Unexpected affiliate link'):
   shops.build(feed({**row,'aw_deep_link':row['aw_deep_link'].replace('3124230','1')}),'mobielnl')

if __name__=='__main__':unittest.main()

