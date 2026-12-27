# Blogs (stories and case studies)

The site no longer publishes daily news. It publishes one blog story a day: an interesting story or case study about a product or about finance.

1. Add the story to `news/data/YYYY-MM-DD.json` (a list with 1 story; copy the shape of a blog story in `2026-12-21.json`). Set `"kind": "blog"`.
2. Run `python3 news/build.py`. It checks the file and writes every page, the Blogs section on the home page, the Blogs page and the sitemap.
3. Commit and push to `main`.

Rules for stories
- Topics: products (launches, flops, comebacks, pricing, design or quality decisions) and finance (debt, cash flow, buyouts, funding, pricing, fraud lessons, turnarounds). Real companies and real events, old or recent. Titles start with "Case study:", "Product story:" or "From the failure files:".
- Every fact and number must be in at least one linked reliable source, and the main facts in two. No politics, war or tragedy for its own sake.
- Own words only: about 180 to 280 words, plain English, no copied sentences, no quotes. No investment advice.
- Never copy photos. `art` is one of our own drawings in `news/art`: apps, aviation, banking, cars, chips, cyber, energy, jobs, markets, property, retail, shipping. Pick the closest; avoid the one used the day before.
- `title` up to 75 characters, `summary` up to 130. `matters` is one practical lesson for an office or small business.
- Do not repeat a company or story already on the Blogs page.
- Drawings come from `src/art3d.js`, in the site's navy and sky colours.

Older daily news pages stay online under "Earlier news" on the Blogs page.

Search engines
- Article pages carry `noindex`, and only the Blogs list is in the sitemap. Google's spam policy on "scaled content abuse" covers large numbers of AI-written pages, so these stay out of search to protect the rest of the site. Visitors can still read and share them.
