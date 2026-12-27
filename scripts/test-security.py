"""Offline security regressions: never fetch feeds or follow affiliate links."""
import csv
import base64
import hashlib
from collections import Counter
from html.parser import HTMLParser
from urllib.parse import urljoin, urlsplit, unquote
import xml.etree.ElementTree as ET
import gzip
import importlib.util
import io
import json
import unittest
from pathlib import Path
from unittest.mock import patch

ROOT = Path(__file__).resolve().parent
def load(name, filename):
    spec = importlib.util.spec_from_file_location(name, ROOT / filename)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module

feed = load('feed', 'update-coolblue-prices.py')
security = load('security', 'update-security-policy.py')

HTML = 'const products=' + json.dumps([{'url':'https://www.coolblue.nl/product/123/test.html'}]) + ';'
ROW = {'merchant_id':'85161','merchant_product_id':'123','merchant_deep_link':'https://www.coolblue.nl/product/123/test.html','search_price':'99.95','currency':'EUR','condition':'new','in_stock':'1','merchant_image_url':'https://coolblue.bynder.com/test.jpg'}

def csv_bytes(row):
    out = io.StringIO()
    writer = csv.DictWriter(out, fieldnames=list(ROW))
    writer.writeheader()
    writer.writerows([row] * 100)
    return out.getvalue().encode()

class SiteHTML(HTMLParser):
    def __init__(self):
        super().__init__()
        self.tags = []
        self.ids = []
    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        self.tags.append((tag, attrs))
        if 'id' in attrs:
            self.ids.append(attrs['id'])
    def meta(self, name):
        return next((a.get('content', '') for t, a in self.tags
                     if t == 'meta' and a.get('name') == name), '')

class SecurityTests(unittest.TestCase):
    def test_expected_price_and_official_image(self):
        result = feed.build(gzip.compress(csv_bytes(ROW)), HTML)
        self.assertEqual(result['prices']['123']['price'], 99.95)
        self.assertEqual(result['prices']['123']['imageUrl'], ROW['merchant_image_url'])
    def test_invalid_prices_and_identity_fail_closed(self):
        for field, value in [('merchant_id','1'),('merchant_product_id','456'),('merchant_deep_link','https://www.coolblue.nl/product/456/'),('merchant_deep_link','http://www.coolblue.nl/product/123/'),('merchant_deep_link','https://user@www.coolblue.nl/product/123/'),('merchant_deep_link','https://www.coolblue.nl:444/product/123/'),('search_price','NaN'),('search_price','Infinity'),('search_price','-1'),('currency','USD'),('condition','used'),('in_stock','0')]:
            with self.subTest(field=field, value=value), self.assertRaises(ValueError):
                feed.build(csv_bytes({**ROW,field:value}), HTML)
    def test_untrusted_images_are_removed(self):
        for url in ['javascript:alert(1)','data:text/html,test','http://image.coolblue.nl/a','https://image.coolblue.nl.evil.example/a','https://user@image.coolblue.nl/a','https://coolblue.bynder.com:444/a']:
            with self.subTest(url=url):
                self.assertNotIn('imageUrl',feed.build(csv_bytes({**ROW,'merchant_image_url':url}),HTML)['prices']['123'])
    def test_feed_hosts_are_exact_https_only(self):
        for url in ['http://productdata.awin.com/a','https://productdata.awin.com.evil.example/a','https://key@productdata.awin.com/a','https://productdata.awin.com:444/a','file:///etc/passwd']:
            with self.subTest(url=url), self.assertRaises(ValueError):feed.check_url(url)
    def test_redirects_revalidate_host(self):
        with self.assertRaises(ValueError):
            feed.SafeRedirect().redirect_request(None,None,302,'',{},'https://evil.example/')
    def test_decompression_and_row_limits(self):
        with patch.object(feed,'MAX_FEED_BYTES',20), self.assertRaises(ValueError):
            feed.build(gzip.compress(b'x'*1000),HTML)
        with patch.object(feed,'MAX_FEED_ROWS',10), self.assertRaises(ValueError):
            feed.build(csv_bytes(ROW),HTML)
    def test_csp_hashes_match_exact_scripts(self):
        source=(ROOT.parent/'index.html').read_text() if (ROOT.parent/'index.html').exists() else (ROOT/'index.html').read_text()
        expected=security.policy(source)
        self.assertIn('content="'+expected+'"', source)
        self.assertNotIn("'unsafe-inline'", expected.split('script-src ')[1].split(';')[0])
        self.assertIn("script-src-attr 'none'", expected)
        self.assertIn("base-uri 'none'", expected)
        self.assertIn("form-action 'none'", expected)
        self.assertNotEqual(expected,security.policy(source.replace('<script>', '<script>/* changed */',1)))
    def test_inline_handlers_and_new_external_scripts_rejected(self):
        for source in ['<img onerror="alert(1)">','<script src="https://evil.example/a.js"></script>']:
            with self.subTest(source=source), self.assertRaises(ValueError):security.policy(source)
    def test_promotion_script_is_hash_pinned_and_generator_repairs_sri(self):
        source=(ROOT.parent/'index.html').read_text()
        src='/assets/black-friday-acties.js'
        digest=security.local_digest(src)
        self.assertIn('src="'+src+'" integrity="'+digest+'"', source)
        self.assertIn("'"+digest+"'", security.policy(source))
        self.assertNotIn('https://www.mijnkoophelder.nl'+src, security.policy(source))
        changed=source.replace('integrity="'+digest+'"', 'integrity="sha256-invalid"', 1)
        self.assertEqual(source, security.refresh_local_integrity(changed))
        missing=source.replace(' integrity="'+digest+'"', '', 1)
        with self.assertRaises(ValueError):
            security.policy(missing)
        self.assertEqual(security.policy(source), security.policy(security.refresh_local_integrity(missing)))
        unknown=source.replace(src, '/assets/unreviewed.js', 1)
        with self.assertRaises(ValueError):
            security.policy(security.refresh_local_integrity(unknown))
        duplicate=source.replace('</head>', '<script src="'+src+'" integrity="'+digest+'"></script></head>', 1)
        with self.assertRaises(ValueError):
            security.policy(duplicate)
    def test_public_page_links_metadata_and_sitemap(self):
        site = ROOT.parent
        base = 'https://www.mijnkoophelder.nl/'
        host = urlsplit(base).hostname
        urls = [e.text for e in ET.parse(site / 'sitemap.xml').iter(
            '{http://www.sitemaps.org/schemas/sitemap/0.9}loc')]
        self.assertEqual(len(urls), len(set(urls)), 'duplicate sitemap URL')
        self.assertIn('Sitemap: ' + base + 'sitemap.xml', (site / 'robots.txt').read_text())
        self.assertIn(base, urls)
        pages = {}
        for path in sorted(site.glob('*.html')):
            page = SiteHTML()
            page.feed(path.read_text(encoding='utf-8'))
            pages[path.name] = page
        # Query-based sections of the homepage set their canonical in JavaScript.
        for url in urls:
            u = urlsplit(url)
            self.assertEqual((u.scheme, u.hostname, u.fragment), ('https', host, ''))
            target = unquote(u.path.lstrip('/')) or 'index.html'
            self.assertIn(target, pages, url)
            self.assertNotIn('noindex', pages[target].meta('robots').lower(), url)
        for name, page in pages.items():
            with self.subTest(page=name):
                self.assertFalse([i for i, n in Counter(page.ids).items() if n > 1], 'duplicate IDs')
                if 'noindex' not in page.meta('robots').lower():
                    self.assertTrue(page.meta('description').strip(), 'missing description')
                    canonical = [a.get('href') for t, a in page.tags
                                 if t == 'link' and a.get('rel') == 'canonical']
                    if name != 'index.html':
                        self.assertEqual(canonical, [base + name], 'wrong/missing canonical')
                        self.assertIn(canonical[0], urls, 'public canonical missing from sitemap')
                for tag, attrs in page.tags:
                    for key in ('href', 'src'):
                        value = attrs.get(key)
                        if not value:
                            continue
                        u = urlsplit(urljoin(base + name, value))
                        if u.hostname != host:
                            continue
                        target = unquote(u.path.lstrip('/')) or 'index.html'
                        self.assertTrue((site / target).is_file(), f'broken local reference: {value}')
                        if tag == 'a' and u.fragment and target in pages:
                            self.assertIn(unquote(u.fragment), pages[target].ids, f'broken anchor: {value}')
                        if tag == 'script' and key == 'src' and attrs.get('integrity'):
                            digest = 'sha256-' + base64.b64encode(hashlib.sha256((site / target).read_bytes()).digest()).decode()
                            self.assertIn(digest, attrs['integrity'].split(), f'wrong integrity: {target}')

    def test_local_script_integrity_is_required(self):
        source=(ROOT.parent/'index.html').read_text()
        for changed in [source.replace('integrity="sha256-', 'integrity="sha256-invalid', 1),
                        source.replace('/assets/awin-clickref.js', '/assets/unreviewed.js', 1)]:
            with self.subTest(source=changed[:80]), self.assertRaises(ValueError):
                security.policy(changed)

if __name__=='__main__': unittest.main()
