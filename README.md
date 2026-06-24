# Clear Cut CFI — Website

Static site for **clearcutcfi.com**, built for GitHub Pages. Muted blue/grey design, SEO-ready (meta tags, schema.org structured data, sitemap), with founders-list email capture on every page.

---

## 1. Deploy to GitHub Pages (one time, ~10 min)

1. Create a new GitHub repository (e.g. `clearcutcfi-site`). Public or private both work with Pages.
2. Upload everything in this folder to the repo root (drag-and-drop on github.com works, or `git push`).
3. In the repo: **Settings → Pages** → Source: **Deploy from a branch** → Branch: **main** / **/(root)** → Save.
4. Custom domain: still in **Settings → Pages**, enter `clearcutcfi.com`.
5. At your domain registrar, add DNS records:
   - **A records** for `clearcutcfi.com` (apex) pointing to GitHub Pages:
     `185.199.108.153`, `185.199.109.153`, `185.199.110.153`, `185.199.111.153`
   - **CNAME record** for `www` → `YOUR-GITHUB-USERNAME.github.io`
6. Back in Settings → Pages, wait for the DNS check, then tick **Enforce HTTPS**.

> ⚠️ There is **no `CNAME` file** in this repo right now (see §2, item 1). Until you add one and point DNS, the site serves at `https://qdupper-bit.github.io/` while every canonical/OG URL points to `clearcutcfi.com`. Add a root `CNAME` file containing `clearcutcfi.com`, **or** find-and-replace `clearcutcfi.com` → `qdupper-bit.github.io` across the HTML, `sitemap.xml`, and `robots.txt` if you're staying on the github.io domain.

> **Local preview:** links are root-relative (`/css/style.css`), so don't open files directly. From this folder run `python -m http.server` and visit http://localhost:8000.

---

## 2. Before launch — what still needs *you*

These are the only things left that require your own accounts or personal details:

1. **Custom domain / `CNAME` (most important).** Every canonical URL, Open Graph tag, and the sitemap point to `https://clearcutcfi.com/`, but there is **no `CNAME` file** in the repo (it was removed at some point), so right now the site serves at `https://qdupper-bit.github.io/` and the canonicals point to a domain that isn't wired up yet. To fix:
   - If you **own and want** `clearcutcfi.com`: add a one-line file named `CNAME` at the repo root containing `clearcutcfi.com`, point DNS at GitHub Pages (apex A records `185.199.108.153/109/110/111`, and a `www` CNAME to `qdupper-bit.github.io`), then set the custom domain under **Settings → Pages** and tick **Enforce HTTPS**. The canonicals then become correct automatically.
   - If you are **launching at `qdupper-bit.github.io` for now**: do a find-and-replace of `clearcutcfi.com` → `qdupper-bit.github.io` across the HTML, `sitemap.xml`, and `robots.txt` so the canonicals match where the site actually lives.
   - I left this untouched on purpose — adding a `CNAME` for a domain whose DNS isn't ready can take the live site offline, so it's your call.
2. **Email form (2 min).** Create a free form at https://formspree.io, copy your endpoint, and paste it into the **one line** at the top of `js/main.js` (`FORM_ENDPOINT`). Every signup form on the site uses it. Until then, submitting a form shows a "not configured yet" message (visitors can't actually sign up).
   - When you're ready for a real email platform (Kit, Mailchimp, etc.), you can point the forms there instead — but Formspree is plenty for collecting the founders list.
3. **Contact email.** Replace `hello@clearcutcfi.com` in `/contact/index.html` with your real address (and set that mailbox up). Also skim `/privacy/index.html` so it matches your actual tools.
4. **(Optional) Personalize the About page.** The "Who's behind this" section now reads as finished copy without revealing any placeholders. If you want your name, certificates/ratings, and hours on it, there's an HTML comment in `/about/index.html` marking exactly where to add them.

### Already built and done
- **Your six FOI quizzes are live and interactive.** `/quizzes/foi-task-[a-f].html` each draw 10 randomized questions from a 12-question bank, shuffle the answer choices, give instant feedback with an explanation and an FAA reference, score the attempt, and offer a full review plus a re-shuffle/retake. Engine: `js/quiz.js` (+ `css/quiz.css`). Each task's question bank lives in the `window.CCFI_QUIZ` block at the bottom of that task's HTML file — edit that block to add or fix questions (format documented at the top of `js/quiz.js`).

---

## 3. SEO checklist after deploy

1. Verify the site in **Google Search Console** (use the Domain property type — it verifies via DNS).
2. Submit `https://clearcutcfi.com/sitemap.xml` (or your `qdupper-bit.github.io` sitemap if you didn't switch the domain — see item 1 above).
3. Do the same in **Bing Webmaster Tools** (imports from Search Console in one click).
4. At launch, add real prices to the Course structured data in `/courses/index.html` (the `offers` blocks) and update the page copy.

What's already done for you: unique per-page titles and meta descriptions (all ≤160 chars), canonical URLs, Open Graph + Twitter cards with a custom share image and `og:locale`/`og:image:alt`, `theme-color` + web app manifest, schema.org markup (Organization with `knowsAbout`, WebSite, FAQ, Course offers, BlogPosting + breadcrumbs, and `LearningResource` + `BreadcrumbList` on every quiz), visible breadcrumbs across the site, indexable "what this task covers" content on each quiz, complete `sitemap.xml`, `robots.txt`, 404 page, mobile-responsive layout, fast static pages. Validated: all JSON-LD parses and there are zero broken internal links.

---

## 4. Adding a blog post (the SEO engine)

Each post lives in its own folder: `/blog/your-post-slug/index.html`.

1. Copy an existing post folder (e.g. `blog/cfi-lesson-plans-guide/`) and rename it to your new slug.
2. In the new `index.html`, update: `<title>`, meta description, canonical URL, OG tags, the JSON-LD block (headline, dates, URL), the breadcrumb, and the article content.
3. Add a card for it on `/blog/index.html` (copy an existing `post-card`).
4. Add the URL to `sitemap.xml`.
5. Optional: link to it from the homepage blog section and from related posts (internal links help rankings).

Keep targeting one keyword phrase per post (e.g. "CFI spin endorsement", "CFI checkride plan of action") with the phrase in the title, H1, URL slug, and first paragraph.

---

## 5. File map

```
index.html                  Homepage (hero, courses, quizzes, founder offer, FAQ)
courses/index.html          3 courses + waitlist CTAs (#foi, #every-cfi, #complete)
resources/index.html        All 6 FOI quizzes + official FAA references
blog/index.html             Blog listing
blog/<slug>/index.html      4 starter posts
quizzes/foi-task-[a-f].html PLACEHOLDERS — overwrite with your real quizzes
about/  contact/  privacy/  Supporting pages (have TODOs)
css/style.css               Design system (colors/type tokens at the top)
js/main.js                  FORM_ENDPOINT config + form handling + mobile nav
images/                     favicon + og share image
404.html  sitemap.xml  robots.txt  CNAME
```

Questions, tweaks, new pages — just ask.
