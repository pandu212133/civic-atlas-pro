# Civic Atlas Pro — Verified Source Registry

All feeds and APIs below were audited during the research phase. Rather than inventing unverified URLs, sources are categorized into:
- **Verified Live XML/JSON Feeds:** Empirically tested with HTTP 200 and valid RSS/Atom/JSON payloads.
- **Google News Targeted Query Packs:** Live-verified `https://news.google.com/rss/search?q=...&hl=en-IN&gl=IN&ceid=IN:en` discovery adapters for ministries, AP departments, and outlets lacking native RSS.
- **Public Research APIs:** Open scholarly & news discovery endpoints (`Crossref`, `OpenAlex`, `GDELT Doc 2.0`).
- **Official Institutional Portals (Manual / Discovery):** Portals without public XML RSS (`ISRO`, `MEA`, `ECI`, `MoSPI`, `NITI Aayog`, `APPSC`, `AP Govt`, `PRS India`) tracked via official URL entry, permitted HTML metadata discovery, or `site:` Google News query packs.

## 1. Empirically Verified Live RSS Feeds (HTTP 200 Tested)

| ID | Publisher | Verified Feed URL | Format | Scope / Authority |
|---|---|---|---|---|
| `pib-en-national` | Press Information Bureau (English) | `https://pib.gov.in/RssMain.aspx?ModId=6&Lang=1&Regid=3` | RSS 2.0 | Primary Govt |
| `pib-te-regional` | Press Information Bureau (Telugu) | `https://pib.gov.in/RssMain.aspx?ModId=6&Lang=14&Regid=3` | RSS 2.0 | Primary Govt (AP/TG) |
| `pib-hi-national` | Press Information Bureau (Hindi) | `https://pib.gov.in/RssMain.aspx?ModId=6&Lang=2&Regid=3` | RSS 2.0 | Primary Govt |
| `rbi-press` | Reserve Bank of India — Press Releases | `https://rbi.org.in/pressreleases_rss.xml` | RSS 2.0 | Primary Regulator |
| `rbi-pub` | Reserve Bank of India — Publications | `https://www.rbi.org.in/Publication_rss.xml` | RSS 2.0 | Primary Regulator |
| `rbi-speeches` | Reserve Bank of India — Speeches | `https://www.rbi.org.in/speeches_rss.xml` | RSS 2.0 | Primary Regulator |
| `rbi-notif` | Reserve Bank of India — Notifications | `https://www.rbi.org.in/notifications_rss.xml` | RSS 2.0 | Primary Regulator |
| `sebi-rss` | SEBI — Circulars & Orders | `https://www.sebi.gov.in/sebirss.xml` | RSS 2.0 | Primary Regulator |
| `hindu-national` | The Hindu — National | `https://www.thehindu.com/news/national/feeder/default.rss` | RSS 2.0 | National Credible |
| `hindu-editorial` | The Hindu — Editorial | `https://www.thehindu.com/opinion/editorial/feeder/default.rss` | RSS 2.0 | National Credible |
| `hindu-ap` | The Hindu — Andhra Pradesh | `https://www.thehindu.com/news/national/andhra-pradesh/feeder/default.rss` | RSS 2.0 | State Credible (AP) |
| `hindu-economy` | The Hindu — Economy | `https://www.thehindu.com/business/Economy/feeder/default.rss` | RSS 2.0 | National Credible |
| `hindu-intl` | The Hindu — International | `https://www.thehindu.com/news/international/feeder/default.rss` | RSS 2.0 | International Credible |
| `hindu-scitech` | The Hindu — Science | `https://www.thehindu.com/sci-tech/science/feeder/default.rss` | RSS 2.0 | National Credible |
| `ie-india` | The Indian Express — India | `https://indianexpress.com/section/india/feed/` | RSS 2.0 | National Credible |
| `ie-explained` | The Indian Express — Explained | `https://indianexpress.com/section/explained/feed/` | RSS 2.0 | National Credible |
| `ie-opinion` | The Indian Express — Opinion | `https://indianexpress.com/section/opinion/feed/` | RSS 2.0 | National Credible |
| `ie-economy` | The Indian Express — Economy | `https://indianexpress.com/section/business/economy/feed/` | RSS 2.0 | National Credible |
| `livemint-news` | Livemint — News | `https://www.livemint.com/rss/news` | RSS 2.0 | Economy Credible |
| `bs-top` | Business Standard — Top Stories | `https://www.business-standard.com/rss/home_page_top_stories.rss` | RSS 2.0 | Economy Credible |
| `et-top` | Economic Times — Top Stories | `https://economictimes.indiatimes.com/rssfeedstopstories.cms` | RSS 2.0 | Economy Credible |
| `dte-stories` | Down To Earth — Stories | `https://www.downtoearth.org.in/stories.rss` | RSS 2.0 | Environment / S&T |
| `livelaw-all` | LiveLaw — Judgments & Courts | `https://www.livelaw.in/google_feeds.xml` | RSS 2.0 | Legal / Judiciary |
| `deccan-chronicle` | Deccan Chronicle | `https://www.deccanchronicle.com/rss_feed/` | RSS 2.0 | Regional (AP/South) |
| `scroll-in` | Scroll.in | `https://feeds.feedburner.com/ScrollinArticles.rss` | RSS 2.0 | National Digital |
| `bbc-world` | BBC News — World | `https://feeds.bbci.co.uk/news/world/rss.xml` | RSS 2.0 | International |
| `sciencedaily-top` | ScienceDaily — Top Science | `https://www.sciencedaily.com/rss/top/science.xml` | RSS 2.0 | S&T Research |

*Note on directory URLs:* `https://www.pib.gov.in/ViewRss.aspx?lang=1&reg=1` and `https://www.rbi.org.in/Scripts/Rss.aspx?Id=28` serve HTML directory pages linking to feeds, not raw XML. Civic Atlas Pro uses the direct XML feed endpoints verified above and surfaces HTML directory URLs as reference links.

## 2. Google News Discovery Query Packs (`en-IN` & `te-IN`)

Built on the live-verified endpoint `https://news.google.com/rss/search?q=<QUERY>&hl=en-IN&gl=IN&ceid=IN:en`:
1. Indian Polity & Constitution
2. Supreme Court & Constitutional Benches
3. Parliament Bills, Acts & PRS Updates
4. Indian Economy & Fiscal Policy
5. RBI Monetary Policy & Banking
6. Environment, Biodiversity & Climate
7. Science, Space (ISRO) & Defence (DRDO)
8. International Relations & Multilateral Summits
9. Central Government Schemes & Welfare
10. Andhra Pradesh State Policy & Governance
11. Andhra Pradesh Budget & Socio-Economic Survey
12. Amaravati Capital & APCRDA
13. Polavaram, Krishna & Godavari Water Disputes
14. AP Ports, Coastal Economy & Industrial Corridors
15. AP Welfare Schemes & Reorganisation Act
16. Agriculture, MSP & Rural Economy
17. Reports, Indices & Global Rankings
18. Social Justice, Health & Education
19. Internal Security & Disaster Management
20. AP Telugu Coverage (`hl=te&gl=IN&ceid=IN:te`)

Plus curated site-scoped feeds for `thehindu.com`, `indianexpress.com`, `prsindia.org`, `mea.gov.in`, `isro.gov.in`, `niti.gov.in`, `eci.gov.in`, `psc.ap.gov.in`, `ap.gov.in`, `thehansindia.com`, `eenadu.net`, `sakshi.com`, and `andhrajyothy.com`, plus full **OPML 2.0 import/export** and unlimited user-added sources in the Source Registry UI (pre-seeded with 55+ verified feeds & query packs and expandable to 250+ via OPML or custom sources).

## 3. Public Research & Discovery APIs

- **Crossref REST API:** `https://api.crossref.org/works?query=...` (Verified HTTP 200 JSON)
- **OpenAlex API:** `https://api.openalex.org/works?search=...` (Verified; supports polite rate limiting & optional user email)
- **GDELT Doc 2.0 API:** `https://api.gdeltproject.org/api/v2/doc/doc?query=...&mode=artlist&format=json` (Subject to 1 req/5s throttling and network timeouts; handled with graceful fallback)
