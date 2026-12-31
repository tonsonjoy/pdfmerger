#!/usr/bin/env python3
"""Search titles, share cards, structured data and help text for every page, plus the
merge / split / compress pages (made from pdf-tools.html). Run from the repo root after
changing pdf-tools.html or the text below:  python3 src/seo.py && python3 news/build.py"""
import json, re, sys
from html import escape as e
from pathlib import Path
R = Path(__file__).resolve().parent.parent; SITE = 'https://eassyoffice.com'
BIZ = 'BusinessApplication'
P = {
'index': dict(t='EassyOffice: Free PDF Editor and Office Tools Online', img='home',
  d='Edit, merge, split and compress PDFs free in your browser, with no upload. Also track renewals, stock, daily tasks and a family budget.'),
'edit-pdf': dict(t='Edit PDF Text and Images Free, No Upload | EassyOffice', img='pdf', app='EassyOffice Edit PDF',
  d='Change text, replace pictures and recolour shapes in a PDF with the original beside you. Free, no account, and the file never leaves your device.',
  how=('How to edit a PDF', ['Choose a PDF, or drop it on the page. It opens twice: the original on the left and your copy on the right.', 'Click any text, picture or shape on the right. Type new words, replace the picture or pick a new colour.', 'Use Add text, Add picture or Add box for anything new, and drag items to move them.', 'Press Download PDF to save your copy. The file you started with is not changed.']),
  qa=[('Is my PDF uploaded?', 'No. The editor runs inside your browser, so the file stays on your computer or phone.'), ('Can I edit a scanned PDF?', 'You can add text, boxes and pictures over a scan, or replace the scanned picture. The words inside a scan are part of a photo, so they cannot be retyped.'), ('Can I open a PDF that has a password?', 'Yes, if you know the password. The editor asks for it, and it never leaves the page.'), ('Do I need an account?', 'No. There is no account, no watermark and no charge.')],
  also=['remove-watermark', 'merge-pdf', 'compress-pdf', 'split-pdf']),
'remove-watermark': dict(t='Remove Watermark From PDF Free, No Upload | EassyOffice', img='pdf', app='EassyOffice Remove Watermark',
  d='Take a DRAFT, CONFIDENTIAL or logo watermark off every page of your PDF. Free, no account, and the file never leaves your device.',
  how=('How to remove a watermark from a PDF', ['Choose a PDF, or drop it on the page. Every page is checked for watermarks.', 'Look at the list. Likely watermarks are already ticked, and the After page shows the result.', 'If one was missed, click it on the Before page. It is marked on every page where it appears.', 'Press Download without watermark to save a clean copy. The file you started with is not changed.']),
  qa=[('How does it work?', 'A PDF keeps its text, pictures and watermark as separate items. The tool finds the watermark item and deletes it from each page, so nothing is covered up and the text underneath stays sharp.'), ('Is my PDF uploaded?', 'No. The work is done inside your browser, so the file stays on your computer or phone.'), ('Can it clean a scanned PDF?', 'Yes, if the mark is lighter than the text or in colour. The tool finds it, or you draw a box round it, and it is filled with the paper colour while dark text is kept. Compare the Before and After pages first, because thin lines and light grey print under the mark can fade.'), ('Which PDFs can I use it on?', 'Your own, or ones you have permission to change. Do not use it to take an owner’s mark off work that is not yours.')],
  also=['edit-pdf', 'merge-pdf', 'compress-pdf']),
'pdf-tools': dict(t='Merge, Split and Compress PDF Free | EassyOffice', img='pdf', app='EassyOffice PDF tools',
  d='Join PDF files, split pages into new files or shrink a PDF for email. Free, no account and no upload: your files stay on your device.',
  how=('Three PDF jobs on one page', ['Merge joins several PDFs into one, in the order you drag them.', 'Split saves every page as its own PDF, or only the page ranges you type.', 'Compress shrinks the pictures inside a PDF and leaves the text sharp.']),
  qa=[('Are my files uploaded?', 'No. Your browser does the work, so the files stay on your device.'), ('Do protected PDFs work?', 'Yes, if you know the password. The page asks for it once. The new file is saved without the password, so keep it somewhere safe.')],
  also=['merge-pdf', 'split-pdf', 'compress-pdf', 'remove-watermark', 'edit-pdf']),
'merge-pdf': dict(t='Merge PDF Files Free, No Upload | EassyOffice', img='pdf', app='EassyOffice Merge PDF', tab='merge', h1='Merge PDF files into one', sub='Put your PDFs in order and save them as a single file. Nothing is uploaded.', short='Merge PDF files',
  d='Join PDF files into one in the order you choose. Free, no account, no watermark and no upload: your files stay on your device.',
  how=('How to merge PDF files', ['Drop your PDFs on the page, or browse to choose them.', 'Drag the files into the order you want. The page shows the total pages and size.', 'Type a name for the new file and press Merge PDFs.', 'Press Download to save the single PDF.']),
  qa=[('How many files can I merge?', 'There is no set limit. Very large files depend on the memory in your computer or phone.'), ('Does merging lower the quality?', 'No. Pages are copied as they are. If the result is too big to email, use Compress PDF afterwards.'), ('Are my files uploaded?', 'No. The files are joined by your own browser, which makes this suitable for contracts, payslips and ID copies.'), ('Can I merge a PDF that has a password?', 'Yes, if you know the password. The merged file is saved without it.')],
  also=['split-pdf', 'compress-pdf', 'edit-pdf']),
'split-pdf': dict(t='Split PDF Into Pages Free, No Upload | EassyOffice', img='pdf', app='EassyOffice Split PDF', tab='split', h1='Split a PDF into separate files', sub='Save every page on its own, or only the pages you need. Nothing is uploaded.', short='Split a PDF',
  d='Save each PDF page as its own file, or take out only the page ranges you need. Free, no account and no upload: the file stays on your device.',
  how=('How to split a PDF', ['Drop one PDF on the page, or browse to choose it.', 'Pick Every Page to get one file for each page, or Custom Ranges for the pages you want.', 'For ranges, type something like 1-3, 5 or 7-end. Each row becomes one new PDF.', 'Press Split PDF and download the files.']),
  qa=[('How do I take one page out of a PDF?', 'Choose Custom Ranges and type that page number, for example 5. You get a new PDF with only that page.'), ('Is the original file changed?', 'No. The new files are copies, and your original stays as it was.'), ('Is my PDF uploaded?', 'No. Your browser splits the file on your own device.')],
  also=['merge-pdf', 'compress-pdf', 'edit-pdf']),
'compress-pdf': dict(t='Compress PDF Free, No Upload | EassyOffice', img='pdf', app='EassyOffice Compress PDF', tab='compress', h1='Compress a PDF', sub='Make scans and photos small enough to email, and keep the text sharp. Nothing is uploaded.', short='Compress a PDF',
  d='Make a PDF smaller for email. Shrinks the pictures and keeps text sharp and searchable. Free, no account and no upload: the file stays on your device.',
  how=('How to make a PDF smaller', ['Drop one PDF on the page, or browse to choose it.', 'Choose Recommended for most files, Extreme for the smallest size, or Less to protect the pictures.', 'For full control, open Custom options and set the resolution, picture quality and colour.', 'Press Compress PDF. The page shows how much was saved.']),
  qa=[('Will the text become blurred?', 'No. Only the pictures are made smaller. Real text stays sharp, and you can still select and search it. In a scan the whole page is a picture, so check small print before you send it.'), ('Why did my PDF hardly shrink?', 'A PDF with mostly text, or with pictures that are already small, has little left to save.'), ('How do I get a scan below an email limit?', 'Try Extreme first. If it is still too big, open Custom options, lower the resolution and choose Grayscale.'), ('Is my PDF uploaded?', 'No. It is compressed by your own browser.')],
  also=['merge-pdf', 'split-pdf', 'edit-pdf']),
'renewals': dict(t='CR, Visa and Licence Expiry Tracker, Free | EassyOffice', img='renewals', app='EassyOffice Renewals', cat=BIZ,
  d='Track CR, NHRA, employee visa, licence, insurance and contract expiry dates for every company you manage, with a pop-up for anything due in 30 days.',
  h1='Know what expires next, in every company', sub='A free renewals tracker for owners, admin and HR in Bahrain and the Gulf. Keep CR, NHRA, visa, licence, insurance and contract dates in one list, and see what is due in the next 30 days.',
  how=('How it works', ['Create a free account and add your first company. You can add more at any time.', 'Add each renewal with its type, number, start date and end date, or bring in your list with the Excel template.', 'When you open the page, a pop-up shows anything due within 30 days.', 'After you renew, enter the new dates so the list stays right.']),
  qa=[('What can I track?', 'Commercial registration (CR), NHRA licences, employee visas, trade and professional licences, insurance and contracts. You can also create your own types, such as a fire safety certificate.'), ('Can I track more than one company?', 'Yes. Each company has its own list, and you can see them together or one at a time.'), ('Can my staff use it?', 'Yes. Invite people by email as an editor, who can change dates, or as a viewer, who can only look.'), ('Does it send email reminders?', 'Not at the moment. The reminder is the pop-up you see when you open the page.'), ('Who can see my dates?', 'Only you and the people you invite to that company.')],
  also=['stock', 'daily-tasks', 'merge-pdf', 'edit-pdf']),
'stock': dict(t='Free Stock Tracker for Clinics and Shops | EassyOffice', img='renewals', app='EassyOffice Stock', cat=BIZ,
  d='Track purchases, sales to each branch, purchase cost, low stock and expiry, with reports for any dates in Excel. Free, shared with your team.',
  h1='Know what you have, and what is running out', sub='A free stock tracker for clinics, shops and offices in Bahrain and the Gulf. Record what comes in and goes out at each branch, and see low stock, expiry dates and stock value.',
  how=('How it works', ['Create a free account and add your company. If you already use Renewals, your companies and staff are there.', 'Add each item with its category, unit and low stock level, or bring in your list with the Excel template.', 'Enter a purchase or a sale to a branch: pick the supplier or branch once, then add all the items. You see the purchase cost as you go.', 'Open the report, choose any dates, and see opening stock, purchases, what each branch got and closing stock. Download it to Excel.']),
  qa=[('Can I track more than one branch?', 'Yes. Save your branches once. Each sale shows which branch it went to, and the report adds up the quantity and purchase cost for each one. If you keep stock in more than one place, use locations and transfers.'), ('How do expiry dates work?', 'Enter the expiry date with the purchase. A sale uses the nearest expiry first, or you can pick the batch yourself. You are warned 60 days before.'), ('How is the stock value worked out?', 'By weighted average cost, in Bahraini dinars, from the unit cost you enter with each purchase. Free items (FOC) bring the average down.'), ('Can my staff use it?', 'Yes. Invite people by email as an editor, who can change stock, or as a viewer, who can only look. The history shows who entered each movement.'), ('Who can see my stock?', 'Only you and the people you invite to that company. They can open its renewals as well.')],
  also=['renewals', 'daily-tasks', 'merge-pdf']),
'daily-tasks': dict(t='Daily Task List and Notes, Free | EassyOffice', img='tasks', app='EassyOffice Daily tasks', cat=BIZ,
  d='A private daily to-do list with a note for each day. Repeat tasks every day or week, and carry over what you did not finish. Free.',
  h1='A fresh list for each working day', sub='Write down what needs doing today and tick it off. Anything unfinished moves to today, and every day has its own note.',
  how=('How it works', ['Create a free account and add today’s tasks. Type them, or press Record and say them.', 'Set a task to repeat every day or every week if it comes back.', 'Tick tasks off as you finish. What is left shows up again today.', 'Write a note for the day. It saves while you type.']),
  qa=[('Who can see my tasks and notes?', 'Only you. They are not shared with anyone else who uses EassyOffice.'), ('Can I speak instead of typing?', 'Yes. Press Record, choose the language you speak and talk. Your browser turns it into text, and some browsers use their own online speech service for this. EassyOffice does not keep the recording. It works in Chrome, Edge and Safari.'), ('Can I use it on my phone and my computer?', 'Yes. Log in with the same email on each one.'), ('Is it free?', 'Yes.')],
  also=['memory-notes', 'renewals', 'family-budget']),
'memory-notes': dict(t='Memory Notes: Split Long Text and Listen | EassyOffice', img='tasks', app='EassyOffice Memory notes', cat='EducationalApplication',
  d='Paste a long page and get small coloured cards that are easy to remember. Listen to them read aloud, hide the words and test yourself. Free.',
  h1='Remember a long page, one small card at a time', sub='Paste a policy, a speech or your study notes. It is split into short coloured cards you can read, listen to and tick off as you learn them.',
  how=('How it works', ['Create a free account, or log in with the one you use for Daily tasks.', 'Press New note and type or paste your text, or press Record a note and speak. Pick a colour, or a different colour for each card.', 'A long page is split into small cards at its headings and sentences. You choose the card size.', 'Press Speak to hear it. Use Hide words to test yourself, and mark the cards you know.']),
  qa=[('Can I speak instead of typing?', 'Yes. Press Record, choose the language you speak and talk. Your browser turns it into text, and some browsers use their own online speech service for this. EassyOffice does not keep the recording. It works in Chrome, Edge and Safari.'), ('How long can a note be?', 'Up to 30,000 characters, which is about ten printed pages.'), ('Which languages can it speak?', 'The ones your phone or computer has a voice for. Arabic, Hindi and Malayalam work when that voice is installed.'), ('Who can see my notes?', 'Only you. Reading aloud is done by your browser, and some browser voices work online.'), ('Can I choose where a card ends?', 'Yes. Type --- on a line of its own and the next card starts there.')],
  also=['daily-tasks', 'renewals', 'edit-pdf']),
'family-budget': dict(t='Shared Family Budget Tracker, Free | EassyOffice', img='budget', app='EassyOffice Family Budget', cat='FinanceApplication',
  d='Record household income and spending with your partner, set a monthly budget in BHD and see when you go over. Free, with export to Excel.',
  how=('How it works', ['Create a free account, start your household and invite your partner.', 'Both of you add income and spending as it happens.', 'Set a budget for the month. Anything that goes over it is shown in red.', 'Under Where the money went, choose a category to see every entry in it. Add your own categories with the New button.', 'Export the month to Excel when you want to keep a copy.']),
  qa=[('Who can see our entries?', 'Only the members of your household.'), ('Which currency does it use?', 'Bahraini dinar (BHD).'), ('Is it free?', 'Yes.')],
  also=['daily-tasks', 'renewals', 'edit-pdf']),
'features': dict(t='Why EassyOffice: Private PDF Tools, Renewals and Tasks', img='home',
  d='What EassyOffice does: edit PDFs without uploading them, track company renewals, plan daily tasks and share a family budget. Free, with nothing to install.'),
'how-to-use': dict(t='How to Use EassyOffice: Short Video Guides', img='home',
  d='Watch short video guides for every EassyOffice tool: edit, merge, split and compress PDFs, remove watermarks, track renewals, tasks and notes.'),
'news/index': dict(t='Business News Summaries | EassyOffice', img='news', d='Short business news summaries for busy offices, with links to the full reports.'),
}
NAME = {'edit-pdf': 'Edit a PDF', 'remove-watermark': 'Remove a watermark', 'merge-pdf': 'Merge PDF files', 'split-pdf': 'Split a PDF', 'compress-pdf': 'Compress a PDF', 'renewals': 'Track renewals', 'stock': 'Track stock', 'daily-tasks': 'Plan daily tasks', 'memory-notes': 'Memory notes', 'family-budget': 'Family Budget'}
url = lambda k: SITE + '/' + {'index': '', 'news/index': 'news/'}.get(k, k + '.html')

def head(k):
    p = P[k]; u = url(k); img = f"{SITE}/assets/share-{p['img']}.jpg"
    if k == 'index': ld = [{'@type': 'WebSite', '@id': SITE + '/#site', 'name': 'EassyOffice', 'url': SITE + '/', 'publisher': {'@id': SITE + '/#org'}}, {'@type': 'Organization', '@id': SITE + '/#org', 'name': 'EassyOffice', 'url': SITE + '/', 'logo': SITE + '/assets/icon-512.png', 'email': 'mediafarmingspace@gmail.com'}]
    elif p.get('app'): ld = [{'@type': 'WebApplication', 'name': p['app'], 'url': u, 'description': p['d'], 'applicationCategory': p.get('cat', 'UtilitiesApplication'), 'operatingSystem': 'Any', 'browserRequirements': 'Requires JavaScript', 'isAccessibleForFree': True, 'offers': {'@type': 'Offer', 'price': '0', 'priceCurrency': 'USD'}, 'publisher': {'@type': 'Organization', 'name': 'EassyOffice', 'url': SITE + '/'}}]
    elif k == 'how-to-use': ld = [{'@type': 'VideoObject', 'name': 'How to use ' + n, 'description': FILM[v], 'thumbnailUrl': f'{SITE}/assets/video/{v}.webp', 'contentUrl': f'{SITE}/assets/video/{v}.mp4', 'uploadDate': '2026-12-24T08:00:00+03:00', 'duration': f'PT{s}S'} for _, g in GUIDE for v, n, s in g]
    else: ld = []
    og = ''.join(f'<meta property="og:{a}" content="{e(b)}">' for a, b in [('type', 'website'), ('site_name', 'EassyOffice'), ('title', p['t'].replace(' | EassyOffice', '')), ('description', p['d']), ('url', u), ('image', img), ('image:width', '1200'), ('image:height', '630')])
    s = f'<!-- seo:start (src/seo.py) -->\n{og}<meta name="twitter:card" content="summary_large_image">\n'
    if ld: s += '<script type="application/ld+json">' + json.dumps({'@context': 'https://schema.org', '@graph': ld}, ensure_ascii=False).replace('<', '\\u003c') + '</script>\n'
    return s + '<!-- seo:end -->'
FILM = {'edit-pdf': 'Shows how to change text and colours, swap and move a picture, add new text and download.', 'merge-pdf': 'Shows how to drop several PDFs, put them in order, name the new file and download it.', 'split-pdf': 'Shows how to save every page, or only the page ranges you type.', 'compress-pdf': 'Shows how to choose a compression level and see how much was saved.', 'remove-watermark': 'Shows how to clean a normal PDF and a scan, and how to draw a box round a missed mark.', 'renewals': 'Shows the pop-up, the list, adding and renewing an item, Excel and inviting staff.', 'daily-tasks': 'Shows how to add, repeat and tick tasks, write a note and move between days.', 'memory-notes': 'Shows how to paste a page, pick colours, listen with Speak, test yourself and find your notes.', 'family-budget': 'Shows how to add spending and income, set a budget, invite your partner and export to Excel.'}
def film(k): # how-to video: only downloaded when someone presses play
    return f'''<section class="film" aria-labelledby="filmT"><h2 id="filmT">See how it works in under a minute</h2>
<video controls playsinline preload="none" width="1280" height="720" poster="assets/video/{k}.webp" src="assets/video/{k}.mp4" aria-describedby="filmD"></video><p id="filmD">{e(FILM[k])} The spoken words are on screen. <a href="how-to-use.html">See all video guides</a></p><script src="assets/film.js" defer></script></section>
''' if k in FILM else ''
GUIDE = [('PDF tools', [('edit-pdf', 'Edit PDF', 37), ('remove-watermark', 'Remove watermark', 35), ('merge-pdf', 'Merge PDF', 27), ('split-pdf', 'Split PDF', 25), ('compress-pdf', 'Compress PDF', 27)]),
    ('Work and home', [('renewals', 'Renewals', 36), ('daily-tasks', 'Daily tasks', 28), ('memory-notes', 'Memory notes', 53), ('family-budget', 'Family Budget', 33)])]
def guides(): # every how-to video on one page
    top = '<nav class="jump" aria-label="Guides">' + ''.join(f'<a href="#{k}">{e(n)}</a>' for _, g in GUIDE for k, n, _ in g) + '</nav>'
    return top + ''.join(f'''
<section class="group"><h2>{e(h)}</h2><div class="vids">''' + ''.join(f'''
<article id="{k}"><video controls playsinline preload="none" width="1280" height="720" poster="assets/video/{k}.webp" src="assets/video/{k}.mp4" aria-label="{e(n)} video guide"></video><h3>{e(n)} <span>{s} seconds</span></h3><p>{e(FILM[k])}</p><a class="cta" href="{k}.html">Open {e(n)}</a></article>''' for k, n, s in g) + '</div></section>' for h, g in GUIDE)
def helptext(k):
    p = P[k]; h, steps = p['how']
    return f'''<!-- help:start (src/seo.py) -->
{film(k)}<section class="help">
  <div><h2>{e(h)}</h2><ol>{''.join(f'<li>{e(x)}</li>' for x in steps)}</ol>
  <h2>Also useful</h2><p class="also">{''.join(f'<a href="{a}.html">{e(NAME[a])}</a>' for a in p['also'])}</p></div>
  <div><h2>Questions</h2>{''.join(f'<h3>{e(q)}</h3><p>{e(a)}</p>' for q, a in p['qa'])}</div>
</section>
<!-- help:end -->'''
def sub1(rx, new, s, what):
    s, n = re.subn(rx, lambda m: new, s, count=1, flags=re.S)
    if n != 1: sys.exit('not found: ' + what)
    return s
def apply(k, s):
    p = P[k]
    s = sub1(r'<title>.*?</title>', f"<title>{e(p['t'])}</title>", s, k + ' title')
    s = sub1(r'<meta name="description" content="[^"]*">', f'<meta name="description" content="{e(p["d"])}">', s, k + ' description')
    s = sub1(r'<link rel="canonical" href="[^"]*">', f'<link rel="canonical" href="{url(k)}">', s, k + ' canonical')
    s = sub1(r'<!-- seo:start.*?<!-- seo:end -->', head(k), s, k + ' seo markers')
    if k == 'how-to-use': s = sub1(r'<!-- guides:start -->.*?<!-- guides:end -->', '<!-- guides:start -->' + guides() + '<!-- guides:end -->', s, 'guides')
    if 'how' in p: s = sub1(r'<!-- help:start.*?<!-- help:end -->', helptext(k), s, k + ' help markers')
    if k in ('renewals', 'stock', 'daily-tasks', 'memory-notes'): s = sub1(r'<!-- pitch:start.*?<!-- pitch:end -->', f'<!-- pitch:start --><section class="pitch"><h1>{e(p["h1"])}</h1><p>{e(p["sub"])}</p></section><!-- pitch:end -->', s, k + ' pitch markers')
    return s
if __name__ == '__main__':
    for k in P:
        if 'tab' in P[k] or k == 'news/index': continue
        f = R/(k + '.html'); f.write_text(apply(k, f.read_text('utf-8')), 'utf-8')
    base = (R/'pdf-tools.html').read_text('utf-8')
    for k in ('merge-pdf', 'split-pdf', 'compress-pdf'):
        p = P[k]; s = apply(k, base)
        s = sub1(r'<h1 class="pt">.*?</h1>\s*<p class="ps">.*?</p>', f'<h1 class="pt">{e(p["h1"])}</h1>\n<p class="ps">{e(p["sub"])}</p>', s, k + ' heading')
        tabs = '<nav class="tabs" aria-label="PDF tools">' + ''.join(f'<a class="tab{" active" if t == p["tab"] else ""}" id="tab-{t}" href="{t}-pdf.html"{" aria-current=page" if t == p["tab"] else ""}><span class="tab-ic" aria-hidden="true">{i}</span> {t.title()}</a>' for t, i in (('merge', '🔗'), ('split', '✂️'), ('compress', '🗜'))) + '</nav>'
        s = sub1(r'<div class="tabs">.*?</div>', tabs, s, k + ' tabs')
        s = sub1(r'fromHash\(\);', f"T('{p['tab']}');", s.replace("addEventListener('hashchange',fromHash);", ''), k + ' tab script')
        s = s.replace('<!DOCTYPE html>', f'<!DOCTYPE html>\n<!-- Made from pdf-tools.html by src/seo.py. Do not edit here. -->', 1)
        (R/(k + '.html')).write_text(s, 'utf-8')
    for k, p in P.items():
        if not 25 <= len(p['t']) <= 62 or not 70 <= len(p['d']) <= 158: print('length check:', k, len(p['t']), len(p['d']))
    print('ok', len(P), 'pages')
