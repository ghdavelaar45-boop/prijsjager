"""Generate direct legal/information pages from the single existing contact section."""
from pathlib import Path
import argparse
import html
import re
ROOT=Path(__file__).resolve().parents[1]
BASE='https://www.mijnkoophelder.nl'
def generate():
    src=(ROOT/'index.html').read_text()
    contact=re.search(r'<section class="panel footerInfo" id="contact">(.+?)</section>',src,re.S).group(1)
    privacy=re.search(r'<details id="privacyNotice"><summary><strong>Privacy en jouw gegevens</strong></summary>(.*?)</details>',contact,re.S).group(1)
    copyright=re.search(r'<details id="copyrightNotice"><summary><strong>(.*?)</strong></summary>(.*?)</details>',contact,re.S)
    disclaimer=re.search(r'<details><summary><strong>Disclaimer</strong></summary>(.*?)</details>',contact,re.S).group(1)
    intro=contact.split('<details',1)[0].replace('<h2>Contact en informatie</h2>','<h1>Contact en informatie</h1>',1)
    privacy=re.sub(r'<button type="button" class="secondary" id="clearSavedData">.*?</button><p id="privacyStatus"[^>]*></p>', '<p><a href="/?pagina=contact#privacyNotice">Wis mijn opgeslagen favorieten</a></p>',privacy, count=1,flags=re.S)
    contact_body=intro+'<section id="privacy"><h2>Privacy en jouw gegevens</h2>'+privacy+'</section><section id="voorwaarden"><h2>Disclaimer en voorwaarden</h2>'+disclaimer+'</section>'
    copyright_body='<h1>'+copyright.group(1)+'</h1>'+copyright.group(2).replace('href="/?pagina=contact"','href="/contact-privacy.html"')
    records=[('contact-privacy.html','Contact, privacy en voorwaarden','Contactgegevens, privacyinformatie en voorwaarden van KoopHelder.',contact_body),('auteursrecht.html','Auteursrecht en gebruiksrechten','Auteursrecht, gebruiksrechten en beeldlicenties van KoopHelder.',copyright_body)]
    header=re.search(r'<header class="kh-site-header">.*?</header>',(ROOT/'laptops-vergelijken.html').read_text(),re.S).group(0)
    context='<nav class="kh-site-context" aria-label="Paginanavigatie"><a href="/?pagina=koopgids">← Koopgids</a></nav>'
    pages={}
    for filename,title,desc,body in records:
        url=BASE+'/'+filename
        name=html.escape(title+' | KoopHelder')
        description=html.escape(desc,quote=True)
        pages[filename]=f'''<!doctype html>
<html lang="nl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none';base-uri 'none';object-src 'none';script-src 'none';style-src 'self' 'unsafe-inline';img-src 'self';form-action 'none';upgrade-insecure-requests">
<meta name="referrer" content="no-referrer"><meta name="robots" content="index,follow">
<title>{name}</title><meta name="description" content="{description}"><link rel="canonical" href="{url}">
<meta property="og:url" content="{url}"><meta property="og:title" content="{name}"><meta property="og:description" content="{description}"><meta property="og:image" content="{BASE}/assets/koophelder-social-preview.png"><meta name="twitter:card" content="summary_large_image">
<link rel="icon" href="/assets/koophelder-kh.svg" type="image/svg+xml">
<style>
*{{box-sizing:border-box}}body{{margin:0;background:#f3f6f9;color:#17263a;font:16px/1.6 Arial,sans-serif}}header,footer{{background:#132e50;color:#fff;padding:18px 20px}}header{{border-bottom:3px solid #f5a623}}header .wrap,footer .wrap{{max-width:900px;margin:auto}}header .wrap{{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap}}header img{{display:block;width:min(240px,65vw);height:auto}}header a,footer a{{color:#fff}}main{{max-width:900px;margin:auto;padding:20px}}h1,h2,h3{{color:#132e50;line-height:1.3}}h1{{font-size:clamp(28px,5vw,36px);margin-top:0}}h2{{margin-top:30px;font-size:23px}}h3{{font-size:18px}}p,li{{overflow-wrap:anywhere}}a{{color:#174c89;text-underline-offset:3px}}a:focus-visible{{outline:3px solid #f5a623;outline-offset:3px}}footer nav{{display:flex;flex-wrap:wrap;gap:10px 18px}}.muted{{color:#526174}}.small{{font-size:.875rem}}@media(max-width:600px){{main{{padding:16px}}header,footer{{padding:14px 16px}}}}
</style><link rel="stylesheet" href="/assets/kh-site-header.css?v=20270102"></head>
<body>{header}{context}
<main id="inhoud">{body}</main>
<footer><div class="wrap">© 2026 G.H. Davelaar · KoopHelder<nav aria-label="Informatie"><a href="/contact-privacy.html">Contact, privacy en voorwaarden</a><a href="/auteursrecht.html">Auteursrecht en gebruiksrechten</a><a href="/">Startpagina</a></nav></div></footer></body></html>
'''
    return pages
def main():
    parser=argparse.ArgumentParser();parser.add_argument('--check',action='store_true');args=parser.parse_args()
    for filename,content in generate().items():
        p=ROOT/filename
        if args.check:
            assert p.is_file() and p.read_text()==content, f'{filename}: outdated, run scripts/build-legal-pages.py'
        else:p.write_text(content)
if __name__=='__main__':main()
