import importlib.util
from datetime import datetime,timezone
from pathlib import Path
spec=importlib.util.spec_from_file_location('drops',Path(__file__).with_name('price-drops.py'))
m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m)
now=datetime(2026,12,28,12,tzinfo=timezone.utc)
def snap(date,price):
    return {s:{'fetchedAt':date,'rows':{'123':['Test product','Merk','Type',price]}} for s in m.SHOPS}
a=snap('2026-12-28T00:00:00+00:00',10000)
b=snap('2026-12-28T06:00:00+00:00',8000)
result=m.calculate(a,b,{},now)
assert len(result['drops'])==len(m.SHOPS)
assert {x['shop'] for x in result['drops']}==set(m.SHOPS)
assert not m.calculate(a,a,{},now)['drops']
assert not m.calculate(b,a,{},now)['drops']
c=snap('2026-12-28T12:00:00+00:00',8000)
assert len(m.calculate(b,c,result,now)['drops'])==len(m.SHOPS)
c['expert']['rows']['123'][0]='Andere variant'
c['hobo']['rows'].clear()
assert len(m.calculate(b,c,result,now)['drops'])==len(m.SHOPS)-2
assert not m.calculate(a,b,{},datetime(2027,1,1,tzinfo=timezone.utc))['drops']
assert len(m.snapshot(m.ROOT/'data'))==len(m.SHOPS)
print('Price-drop checks passed for all configured shops, exact identity, expiry and unavailable products')
