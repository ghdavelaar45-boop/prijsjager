import importlib.util,unittest
from pathlib import Path
p=Path(__file__).with_name('match-shop-products.py');s=importlib.util.spec_from_file_location('matches',p);m=importlib.util.module_from_spec(s);s.loader.exec_module(m)
CFG={'coolblue':{'mid':'85161'},'acer':{'mid':'17133'},'smartphonehoesjes':{'mid':'8261'}}
def row(shop,pid,**values):
 return {'condition':'new','product_name':'Acer Laptop 16 GB','brand_name':'Acer','ean':'4006381333931','aw_deep_link':f'https://www.awin1.com/pclick.php?p={pid}&a=3124230&m={CFG[shop]["mid"]}',**values}
def match(a=None,b=None):
 return m.build({'coolblue':[row('coolblue','1',**(a or {}))],'acer':[row('acer','2',**(b or {}))]},CFG,'2026-10-24T00:00:00+00:00')['groups']
class Matches(unittest.TestCase):
 def test_same_gtin_new_product_across_shops(self):self.assertEqual(match()[0]['members'],[['acer','2'],['coolblue','1']])
 def test_leading_zero_gtin_formats(self):self.assertEqual(m.gtin('4006381333931'),m.gtin('04006381333931'))
 def test_invalid_checksums_and_placeholders(self):
  for code in ['4006381333932','0000000000000','123','4e12','4006381333931,123']:
   self.assertIsNone(m.gtin(code))
 def test_different_gtin_brand_condition_and_bundle_not_merged(self):
  for change in [{'ean':'5901234123457'},{'brand_name':'HP'},{'condition':'used'},{'condition':''},{'product_name':'Acer Laptop + muis'},{'product_name':'Acer Laptop Bundle'}]:
   self.assertEqual(match(b=change),[])
 def test_conflicting_mpn_and_gtin_fields(self):
  self.assertEqual(match(a={'mpn':'NX.ABC.001'},b={'mpn':'NX.ABC.002'}),[])
  self.assertEqual(match(b={'product_GTIN':'5901234123457'}),[])
 def test_package_quantity_must_agree_even_if_barcode_matches(self):
  pair={'product_name':'Speaker (per paar)'}
  self.assertEqual(match(a=pair),[])
  self.assertEqual(match(a=pair,b={'product_name':'Speaker (per stuk)'}),[])
  self.assertEqual(match(a=pair,b={'product_name':'Speaker set van 3'}),[])
  self.assertEqual(len(match(a=pair,b={'product_name':'Speaker (2 stuks)'})),1)
 def test_conflicting_title_colours_veto_even_when_ean_matches(self):
  self.assertEqual(match(a={'product_name':'Apple iPhone 16 128GB Groen'},b={'product_name':'Apple iPhone 16 128GB Smartphone Blauw'}),[])
  self.assertEqual(match(a={'product_name':'Google Pixel 10a 128GB Zwart 5G'},b={'product_name':'Google Pixel 10a 128GB White 5G'}),[])
  self.assertEqual(match(a={'product_name':'Neomounts Vloerstandaard voor Sonos ERA 300 Wit'},b={'product_name':'Neomounts Speaker stand for Sonos Era 300 - 85 cm height Audio vloerstandaard Zwart'}),[])
  for a,b in [('Garmin Fenix 8 Zwart 51mm','Garmin Fenix 8 51mm Smartwatch Grijs'),
              ('Samsung Galaxy Watch 9 LTE Wit 40mm','Samsung Galaxy Watch9 40mm LTE Smartwatch Beige'),
              ('Logitech MK470 Slim Draadloos Toetsenbord en Muis Grijs QWERTY','Logitech MK470 desktop zwart'),
              ('Garmin Venu 4 Zilver/Paars 41 mm','Garmin Venu 4 (41mm) Smartwatch Grijs')]:
   self.assertEqual(match(a={'product_name':a},b={'product_name':b}),[])
  self.assertEqual(len(match(a={'product_name':'Garmin Fenix 8 Zwart 51 mm'},b={'product_name':'Garmin Fenix 8 51mm Black'})),1)
  self.assertEqual(len(match(a={'product_name':'Logitech MK470 Zwart QWERTY'},b={'product_name':'Logitech MK470 Black'})),1)
  self.assertEqual(len(match(a={'product_name':'Samsung Watch Zilver/Groen 44mm'},b={'product_name':'Samsung Watch Zilver'})),1)
  self.assertEqual(len(match(a={'product_name':'Laptop Grijs'},b={'product_name':'Laptop (Grey)'})),1)
  self.assertEqual(len(match(a={'product_name':'Laptop Zwart 5G'},b={'product_name':'Laptop Black 5G'})),1)
  self.assertEqual(len(match(a={'product_name':'Laptop Zwart'},b={'product_name':'Laptop'})),1)
  self.assertEqual(len(match(a={'product_name':'Blue brand name Laptop'},b={'product_name':'Laptop Zwart'})),1)
 def test_ambiguous_same_shop_and_wrong_affiliate_identity(self):
  feeds={'coolblue':[row('coolblue','1'),row('coolblue','3')],'acer':[row('acer','2')]}
  self.assertEqual(m.build(feeds,CFG,'now')['groups'],[])
  self.assertEqual(match(b={'aw_deep_link':'https://www.awin1.com/pclick.php?p=2&a=999&m=17133'}),[])
 def test_three_shops_when_exact_item_exists(self):
  feeds={shop:[row(shop,str(i))] for i,shop in enumerate(CFG,1)}
  self.assertEqual(len(m.build(feeds,CFG,'now')['groups'][0]['members']),3)
 def test_dutch_plaza_and_tradetracker_exact_match(self):
  cfg={**CFG,'dutchplaza':{'mid':'127667'}}
  dutch={**row('coolblue','5'),'condition':'','aw_deep_link':'https://www.awin1.com/pclick.php?p=5&a=3124230&m=127667'}
  yorcom={**row('coolblue','4'),'catalog_id':'4','url':'verified-link'}
  feeds={'dutchplaza':[dutch],'yorcom':[yorcom]}
  verify=lambda url,source:(url,source)==('verified-link','yorcom')
  self.assertEqual(m.build(feeds,cfg,'now',verify)['groups'][0]['members'],[['dutchplaza','5'],['yorcom','4']])
  self.assertEqual(m.build(feeds,cfg,'now')['groups'],[])
  for update in [{'condition':'used'},{'product_name':'Refurbished Acer Laptop'},{'ean':'5901234123457'}]:
   self.assertEqual(m.build({**feeds,'dutchplaza':[{**dutch,**update}]},cfg,'now',verify)['groups'],[])
if __name__=='__main__':unittest.main()
