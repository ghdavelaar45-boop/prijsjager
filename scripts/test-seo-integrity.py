"""Offline regression checks for public sitemap, metadata and local page links."""
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import urljoin, urlsplit, parse_qs, unquote
import xml.etree.ElementTree as ET
import re

ROOT = Path(__file__).resolve().parents[1]
BASE = 'https://www.mijnkoophelder.nl'
PREVIEW = BASE + '/assets/koophelder-social-preview.png'

class Page(HTMLParser):
    def __init__(self, path):
        super().__init__()
        self.meta = {}
        self.canonicals = []
        self.hrefs = []
        self.title = ''
        self.in_title = False
        self.feed(path.read_text())
    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        if tag == 'title':
            self.in_title = True
        if tag == 'link' and a.get('rel') == 'canonical':
            self.canonicals.append(a.get('href'))
        if tag == 'meta':
            key = a.get('name') or a.get('property')
            if key:
                if key in ('description','robots','twitter:card') or key.startswith('og:'):
                    assert key not in self.meta, f'Duplicate meta: {key}'
                self.meta[key] = a.get('content', '')
        if tag == 'a' and a.get('href'):
            self.hrefs.append(a['href'])
    def handle_endtag(self, tag):
        if tag == 'title':
            self.in_title = False
    def handle_data(self, data):
        if self.in_title:
            self.title += data

def main():
    urls = [e.text for e in ET.parse(ROOT/'sitemap.xml').iter('{http://www.sitemaps.org/schemas/sitemap/0.9}loc')]
    assert urls and len(urls) == len(set(urls))
    assert f'Sitemap: {BASE}/sitemap.xml' in (ROOT/'robots.txt').read_text()
    assert (ROOT/'assets/koophelder-social-preview.png').is_file()
    pages = {p.name: Page(p) for p in ROOT.glob('*.html')}
    # Pages with search impressions but no recorded clicks (1 January baseline):
    # descriptions must be human-readable and the search/social text must agree.
    for name, phrase in {'coolblue.html':'Coolblue assortiment', 'acer.html':'Acer assortiment',
                         'laptops-vergelijken.html':'Laptops vergelijken'}.items():
        page=pages[name]
        assert page.title.startswith(phrase) and len(page.title) <= 65, name
        assert page.meta['og:title'] == page.title, name+' share title mismatch'
        description=page.meta['description']
        assert 70 <= len(description) <= 160 and 'productfeed' not in description.lower(), name
        assert page.meta['og:description'] == description, name+' share description mismatch'
    # Category guides use one neutral category CTA, not a preferential merchant shortcut.
    for path in ROOT.glob('*-vergelijken.html'):
        source = path.read_text()
        intro = re.search(r'<section class="kh-guide-visual"[^>]*>.*?</section>', source, re.S)
        assert intro, path
        links = re.findall(r'<a\b[^>]*href="([^"]+)"', intro.group())
        assert len(links) == 1 and links[0].startswith('/?pagina=producten&amp;categorie='), (path, links)
    photo = ROOT/'assets/sfeerbeelden/laptop-thuiswerken.jpg'
    assert photo.is_file() and photo.stat().st_size > 10000
    assert '/assets/sfeerbeelden/laptop-thuiswerken.jpg' in (ROOT/'laptops-vergelijken.html').read_text()
    assert 'laptop-thuiswerken.jpg — https://www.pexels.com/photo/a-person-using-laptop-6889204/' in (ROOT/'assets/sfeerbeelden/BRONNEN.txt').read_text()
    # Each guide uses the same thirteen category destinations, including the current category label.
    expected_routes = ['/smartphones-vergelijken.html','/laptops-vergelijken.html','/televisies-vergelijken.html','/audio-vergelijken.html','/cameras-vergelijken.html','/drones-vergelijken.html','/tablets-vergelijken.html','/smartwatches-vergelijken.html','/monitoren-vergelijken.html','/keukenapparatuur-vergelijken.html','/accessoires.html','/pastcheck-exact.html#printer','/monitoren-vergelijken.html#gaming']
    for path in [*ROOT.glob('*-vergelijken.html'), ROOT/'koptelefoon-kiezen.html', ROOT/'accessoires.html', ROOT/'pastcheck-exact.html']:
        content = path.read_text()
        nav = re.search(r'<nav class="kh-guide-categories".*?</nav>', content, re.S)
        assert nav, path
        routes = re.findall(r'<(?:a href|span aria-current="page" data-route)="([^"]+)"', nav.group())
        assert routes == ['/?pagina=koopgids', *expected_routes], (path, routes)
        assert '/assets/kh-guide-layout.css?' in content, path
        assert "style-src 'self'" in content, (path, 'local guide stylesheet must be allowed by CSP')
    assert '/assets/sfeerbeelden/tv.jpg' in (ROOT/'televisies-vergelijken.html').read_text()
    assert '/assets/sfeerbeelden/phone-mixkit.jpg' in (ROOT/'smartphones-vergelijken.html').read_text()
    # One shared, responsive header on every public standalone page.
    header_pattern=r'<header class="kh-site-header">.*?</header>'
    shared=re.search(header_pattern,(ROOT/'laptops-vergelijken.html').read_text(),re.S).group()
    for path in ROOT.glob('*.html'):
        if path.name in ('index.html','beheer-statistieken.html'): continue
        content=path.read_text()
        assert re.search(header_pattern,content,re.S).group()==shared, (path,'standalone header drift')
        assert '/assets/kh-site-header.css?v=20270102' in content, path
    # Commission disclosures must be in footers only, never on product cards or in the body.
    for path in ROOT.glob('*.html'):
        source = path.read_text()
        body = re.sub(r'<footer\b.*?</footer>', '', source, flags=re.S | re.I)
        assert not re.search(r'commissie|vergoeding (?:van de winkel )?ontvangen|advertentielinks:', body, re.I), f'{path.name}: commission outside footer'
    # Visitor-facing text must use neutral terms; affiliate identifiers/URLs and
    # privacy information about named partner networks are not altered.
    class VisibleCopy(HTMLParser):
        def __init__(self):
            super().__init__()
            self.skip = []
            self.parts = []
        def handle_starttag(self, tag, attrs):
            if tag in ('head', 'script', 'style', 'footer'):
                self.skip.append(tag)
        def handle_endtag(self, tag):
            if tag in self.skip:
                self.skip.remove(tag)
        def handle_data(self, data):
            if not self.skip:
                self.parts.append(data)
    for path in ROOT.glob('*.html'):
        if path.name == 'beheer-statistieken.html':
            continue
        parser = VisibleCopy()
        parser.feed(path.read_text())
        assert not re.search(r'affiliate|advertentielinks', ' '.join(parser.parts), re.I), f'{path.name}: commercial wording outside footer'
    # Informational guides and commercial pages must not reintroduce the removed extra disclosure paragraph.
    for path in [*ROOT.glob('*-vergelijken.html'), ROOT/'koptelefoon-kiezen.html']:
        source = path.read_text()
        assert 'Hoe actueel zijn de prijzen?' not in source, f'{path.name}: repeated price explanation outside footer'
        footer = re.search(r'<footer\b.*?</footer>', source, re.S).group()
        assert not re.search(r'kh-guide-footnote|Advertentielinks:|commissie', footer, re.I), path
        assert 'href="/contact-privacy.html"' in footer and 'href="/auteursrecht.html"' in footer, path
    import subprocess, sys
    subprocess.run([sys.executable, str(ROOT/'scripts/build-legal-pages.py'), '--check'], check=True)
    assert 'affiliate-productfeed' not in (ROOT/'assets/accessoires-catalog.js').read_text()
    assert 'Nederlandse affiliate-assortiment' not in (ROOT/'index.html').read_text()
    for name in ('index.html', 'black-friday.html', 'pastcheck-exact.html',
                 'accessoires.html', 'acer.html', 'audioshop.html', 'bax.html', 'coolblue.html', 'ep.html',
                 'expert.html', 'hobo.html', 'lg.html', 'yorcom.html'):
        source = (ROOT/name).read_text()
        footer = re.search(r'<footer\b.*?</footer>', source, re.S | re.I)
        assert footer and 'Advertentielinks:' not in footer.group(), f'{name}: removed paragraph reintroduced'
        assert 'Auteursrecht en gebruiksrechten' in footer.group(), f'{name}: missing existing rights link'
    for name in ('acties.js', 'pastcheck-exact.js'):
        assert not re.search(r'commissie', (ROOT/'assets'/name).read_text(), re.I), name
    titles = set()
    routes=0
    count=0
    index_html=(ROOT/'index.html').read_text()
    for url in urls:
        u=urlsplit(url)
        assert u.scheme=='https' and u.netloc=='www.mijnkoophelder.nl' and not u.fragment
        path=u.path.lstrip('/') or 'index.html'
        assert path in pages, 'Missing sitemap page: '+path
        page=pages[path]
        assert page.title.strip() and page.meta.get('description'), path+' lacks title or description'
        assert 'noindex' not in page.meta.get('robots','').lower(), path+' sitemap noindex'
        if u.query:
            # This single-page app sets title/canonical after the specific route opens.
            params=parse_qs(u.query)
            assert path=='index.html' and set(params)=={'pagina'} and len(params['pagina'])==1
            route=params['pagina'][0]
            assert re.search(r'"'+re.escape(route)+r'"\s*:\s*\[',index_html), 'No SEO route metadata: '+route
            routes+=1
            continue
        if path!='index.html':
            assert page.canonicals==[url], path+' wrong canonical'
            assert page.meta.get('og:url')==url, path+' wrong share URL'
        assert page.meta.get('og:title') and page.meta.get('og:description'), path+' missing share text'
        assert page.meta.get('og:image')==PREVIEW, path+' wrong preview asset'
        assert page.meta.get('twitter:card') in ('summary','summary_large_image'), path+' wrong card'
        assert page.title not in titles, 'Duplicate title: '+page.title
        titles.add(page.title);count+=1
    for name,page in pages.items():
        for href in page.hrefs:
            u=urlsplit(urljoin(BASE+'/'+name,href))
            if u.scheme in ('http','https') and u.netloc=='www.mijnkoophelder.nl' and u.path.endswith('.html'):
                assert unquote(u.path.lstrip('/')) in pages, f'{name}: missing local page {u.path}'
    print(f'SEO integrity: {count} canonical HTML pages, {routes} app routes, title, robots, verified brand preview and local HTML links passed')

if __name__=='__main__': main()
