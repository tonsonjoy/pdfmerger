#!/usr/bin/env python3
"""Turns news/data/<date>.json into article pages, the news list, the home page section and the sitemap.
Run from the repo root:  python3 news/build.py      See news/README.md"""
import json, re, sys, datetime as dt
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent.parent/'src')); sys.dont_write_bytecode = True
import seo
from html import escape as e
from pathlib import Path
ROOT = Path(__file__).resolve().parent.parent; N = ROOT/'news'; SITE = 'https://eassyoffice.com'
ARTS = {p.stem for p in (N/'art').glob('*.webp')}
days = []
for f in sorted((N/'data').glob('*.json'), reverse=True):
    day = dt.date.fromisoformat(f.stem); items = json.loads(f.read_text('utf-8')); seen = set()
    if not 2 <= len(items) <= 4: sys.exit(f'{f.name}: needs 2 to 4 stories')
    for s in items:
        bad = [k for k in ('slug','art','alt','title','summary','body','matters','sources') if not s.get(k)]
        if bad: sys.exit(f"{f.name}: {s.get('slug')} is missing {bad}")
        if s['art'] not in ARTS: sys.exit(f"{f.name}: unknown picture {s['art']}; use one of {sorted(ARTS)}")
        if not re.fullmatch(r'[a-z0-9-]+', s['slug']) or s['slug'] in seen: sys.exit(f"{f.name}: bad or repeated slug {s['slug']}")
        if len(s['title']) > 75 or len(s['summary']) > 130: sys.exit(f"{f.name}: {s['slug']}: title max 75, summary max 130 characters")
        if any(not u.startswith('https://') for _, u in s['sources']): sys.exit(f"{f.name}: {s['slug']}: sources must be https links")
        if s.get('kind', 'news') not in ('news', 'blog'): sys.exit(f"{f.name}: {s['slug']}: kind must be news or blog")
        s['blog'] = s.get('kind') == 'blog' or s['title'].startswith('From the failure files')
        seen.add(s['slug']); s['file'] = f"{f.stem}-{s['slug']}.html"
    days.append((day, items))
if not days: sys.exit('no news data')
long = lambda d: f"{d:%A} {d.day} {d:%B %Y}"

def page(title, desc, path, body, extra=''):
    return f'''<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{e(title)} | EassyOffice</title>
<meta name="description" content="{e(desc)}">
<link rel="canonical" href="{SITE}/news/{path}">
<link rel="icon" href="../assets/logo.svg" type="image/svg+xml"><link rel="icon" href="../assets/icon-96.png" sizes="96x96"><link rel="apple-touch-icon" href="../assets/icon-180.png">
{extra}<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:opsz,wght@12..96,600;12..96,700&family=Instrument+Sans:wght@400;500;600&display=swap" rel="stylesheet">
<link rel="stylesheet" href="../assets/site.css">
<link rel="stylesheet" href="../assets/news.css">
</head>
<body>
<header class="bar"><a class="brand" href="/"><img src="../assets/logo.svg" alt="">EassyOffice</a>
  <nav aria-label="Main"><span class="work"><a href="../renewals.html">Renewals</a><a href="../daily-tasks.html">Daily tasks</a><a href="../family-budget.html">Family Budget</a></span><span class="rest"><a href="../edit-pdf.html">Edit PDF</a><a href="../pdf-tools.html">PDF tools</a><a href="./"{' aria-current="page"' if not path else ''}>News</a><a href="../features.html">Why us</a></span></nav></header>
<main>
{body}
</main>
<footer><p>News summaries are written by EassyOffice with the help of AI, from the sources linked on each page. Pictures are our own drawings. Spotted a mistake? <a href="mailto:mediafarmingspace@gmail.com">Tell us</a>.</p></footer>
</body>
</html>
'''
def card(s, base, tag='h3', cls='', tab=False):
    t = ' target="_blank"' if tab else ''
    return (f'<a class="story{cls}" href="{base}{s["file"]}"{t}><img src="{base}art/{s["art"]}.webp" width="1200" height="675" loading="lazy" alt="{e(s["alt"])}">'
            f'<span class="txt"><{tag}>{e(s["title"])}</{tag}><span class="sum">{e(s["summary"])}</span></span></a>')

for f in N.glob('20*.html'): f.unlink()
for day, items in days:
    for s in items:
        url = f"{SITE}/news/{s['file']}"; img = f"{SITE}/news/art/{s['art']}.webp"
        ld = json.dumps({'@context':'https://schema.org','@type':'BlogPosting' if s['blog'] else 'NewsArticle','headline':s['title'],'description':s['summary'],'image':[img],'datePublished':str(day),'mainEntityOfPage':url,
            'author':{'@type':'Organization','name':'EassyOffice','url':SITE},'publisher':{'@type':'Organization','name':'EassyOffice'}}, ensure_ascii=False).replace('<', '\\u003c')
        extra = f'<meta name="robots" content="noindex, follow">\n<meta property="og:type" content="article"><meta property="og:title" content="{e(s["title"])}"><meta property="og:description" content="{e(s["summary"])}"><meta property="og:image" content="{img}"><meta property="og:url" content="{url}">\n<script type="application/ld+json">{ld}</script>\n'
        rest = ''.join(card(o, '') for o in items if o is not s)
        body = f'''<article>
  <h1>{e(s['title'])}</h1>
  <p class="lead">{e(s['summary'])}</p>
  <p class="date"><time datetime="{day}">{long(day)}</time></p>
  <img class="pic" src="art/{s['art']}.webp" width="1200" height="675" alt="{e(s['alt'])}">
  {''.join(f'<p>{e(p)}</p>' for p in s['body'])}
  <aside><h2>For your office</h2><p>{e(s['matters'])}</p></aside>
  <h2>{'Sources' if s['blog'] else 'Read the full reports'}</h2>
  <ul class="src">{''.join(f'<li><a href="{e(u)}" target="_blank" rel="noopener">{e(n)}</a></li>' for n, u in s['sources'])}</ul>
</article>
<section class="more"><h2>Also that day</h2><div class="stories">{rest}</div></section>'''
        (N/s['file']).write_text(page(s['title'], s['summary'], s['file'], body, extra), 'utf-8')
news_days = [(d, [s for s in it if not s['blog']]) for d, it in days[:60]]
blogs = [(d, s) for d, it in days for s in it if s['blog']]
lst = ('<h1 class="top">Business news, one coffee long</h1>\n<p class="jump"><a href="#news">News</a><a href="#blog">Blog</a></p>\n'
       '<section class="kind" id="news"><h2>News</h2>\n' + '\n'.join(f'<section class="more"><h3><time datetime="{d}">{long(d)}</time></h3><div class="stories">{"".join(card(s, "") for s in it)}</div></section>' for d, it in news_days if it) + '</section>\n'
       '<section class="kind" id="blog"><h2>Blog</h2><p class="sub">Stories from business history: famous flops and what they teach.</p>\n'
       + (f'<div class="stories">{"".join(card(s, "") for _, s in blogs)}</div>' if blogs else '<p class="sub">The first story is coming soon.</p>') + '</section>')
(N/'index.html').write_text(seo.apply('news/index', page('News and blog', 'News and blog', '', lst, '<!-- seo:start --><!-- seo:end -->\n')), 'utf-8')

day, items = days[0]; top = [s for s in items if not s['blog']]
blog_sec = (f'''
  <section class="blog" id="blog">
    <div class="newshead"><h2>From our blog</h2><p>Stories from business history</p><a class="cta" href="news/#blog">See all stories</a></div>
    <div class="stories">{''.join(card(s, 'news/', tab=True) for _, s in blogs[:3])}</div>
  </section>''' if blogs else '')
sec = f'''<!-- news:start (written by news/build.py) -->
  <section class="news" id="news">
    <div class="newshead"><h2>Business news, one coffee long</h2><p><time datetime="{day}">{long(day)}</time></p><a class="cta" href="news/">See all news</a></div>
    <div class="stories">{''.join(card(s, 'news/', cls=' first' if i == 0 else '', tab=True) for i, s in enumerate(top))}</div>
  </section>{blog_sec}
  <!-- news:end -->'''
h = ROOT/'index.html'; t = h.read_text('utf-8'); t, n = re.subn(r'<!-- news:start.*?<!-- news:end -->', lambda m: sec, t, flags=re.S)
if n != 1: sys.exit('index.html: news markers not found')
h.write_text(t, 'utf-8')
urls = [(f'{SITE}/', day)] + [(f'{SITE}/{p}', None) for p in ('edit-pdf.html','merge-pdf.html','split-pdf.html','compress-pdf.html','pdf-tools.html','renewals.html','daily-tasks.html','family-budget.html','features.html')] + [(f'{SITE}/news/', day)]
(ROOT/'sitemap.xml').write_text('<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' + ''.join(f'<url><loc>{u}</loc>{f"<lastmod>{d}</lastmod>" if d else ""}</url>\n' for u, d in urls) + '</urlset>\n', 'utf-8')
print(f'{long(day)}: {len(top)} news and {min(len(blogs), 3)} blog stories on the home page, {sum(len(i) for _, i in days)} article pages')
