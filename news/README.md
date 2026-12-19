# Daily news

1. Write `news/data/YYYY-MM-DD.json` with 3 stories (copy the shape of an earlier day). First story is the lead.
2. Run `python3 news/build.py`. It checks the file and writes every page, the home page section and the sitemap.
3. Commit and push to `main`.

Rules for stories
- Business news from that day, reported by at least two reliable public sources. Link them. No politics, crime or tragedy for its own sake.
- Own words only: about 120 to 200 words, plain English, no copied sentences, no quotes. Every fact must be in a linked source.
- Never copy photos. `art` is one of our own drawings in `news/art`: apps, aviation, banking, cars, chips, cyber, energy, jobs, markets, property, retail, shipping. Use three different ones in a day.
- Blog stories ("From the failure files" and other business-history pieces) add `"kind":"blog"`. They show under Blog on the news page and "From our blog" on the home page; everything else shows under News.
- `title` up to 75 characters, `summary` up to 130. `matters` is one practical line for an office, never investment advice.
- Drawings come from `src/art3d.js`.

Search engines
- Article pages carry `noindex`, and only the news list is in the sitemap. Google's spam policy on "scaled content abuse" covers large numbers of AI-written pages, so these stay out of search to protect the rest of the site. Visitors can still read and share them.
