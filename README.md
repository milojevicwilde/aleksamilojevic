# Milojević + Wilde — website

A simple, static site: plain HTML/CSS/JS, no build step, no dependencies except
two Google Fonts loaded from a CDN. You can open `index.html` directly in a
browser to preview it, or host it for free using any of the options below.

## File structure

```
index.html          Homepage
about.html           About — studio + two founder bios
projects.html         Projects grid
project-01.html       …04.html   Individual project pages
press.html             Press grid
press-01.html           …03.html   Individual press pages
contact.html           Contact
css/style.css        All styling
js/menu.js            Menu open/close behaviour
js/home.js            Homepage image dissolve (random first image, 7 s interval)
images/home/          The two square homepage images
```

## Hosting it for free

**Netlify Drop (easiest, no account needed to preview)**
1. Go to https://app.netlify.com/drop
2. Drag the whole site folder into the browser window.
3. You'll get a live URL immediately. Create a free account to keep it
   permanently and add a custom domain.

**GitHub Pages**
1. Create a new GitHub repository and push these files to it.
2. In the repo, go to Settings → Pages.
3. Under "Build and deployment", choose "Deploy from a branch", pick `main`
   and the root folder, and save.
4. Your site will be live at `https://yourusername.github.io/repo-name/`.

**Vercel**
1. Go to https://vercel.com, sign up free, and choose "Add New Project".
2. Import the repository (or drag-and-drop the folder via the Vercel CLI).
3. No build command needed — it's a static site.

All three have free tiers that are more than enough for a studio site like
this, and all support connecting a custom domain later.

## Replacing the placeholder content

- **Images** — every image is a light grey placeholder box with a small tag
  telling you the suggested size. Replace each `<div class="img-placeholder ...">`
  with an `<img src="images/your-file.jpg" alt="…">` tag once you have real
  photography. An `images/` folder is included to drop files into.
- **Text in brackets**, like `[Project Name 01]` or `[Placeholder — …]`, is
  meant to be replaced with real copy.
- **Project & press facts** — each project/press page has a small facts list
  (Name, Location, Year, Status, Client / Publication, Date, Type). Edit these
  directly in the HTML.
- To add a 5th project or 4th press item, duplicate one of the existing
  `project-0X.html` or `press-0X.html` files, edit its content, and add a
  matching card to `projects.html` or `press.html`.

## The contact form

The form on `contact.html` doesn't send anywhere yet — a static site has no
server to process it. The simplest free fixes:
- **Formspree** (formspree.io) — free tier, just change the form's `action`
  attribute to the endpoint they give you.
- **Netlify Forms** — if you host on Netlify, add `data-netlify="true"` to the
  `<form>` tag and it works automatically.
- Or simplest of all, remove the form and keep just the `mailto:` link.

## Fonts

Headlines use **Fraunces**, body/nav text uses **Newsreader** — both free
Google Fonts, loaded via `css/style.css`. Change the `font-family` variables
at the top of that file (`--f-display`, `--f-body`) to swap them out.

## Layout system (November 2026)
- **Spacing:** three steps in `css/style.css` (`--s1` small, `--s2` inside a block, `--s3` between
  blocks). `--s3` is exactly the visible gap between the wordmark and the header rule, and text boxes
  are trimmed to their letters, so every block gap matches it by eye. Used on every page: header rule → first line, intro → grid, studio text → founders,
  image row → description, last block → footer rule. Pages only scroll when their content is
  taller than the window.
- **Running text:** one size, weight and colour for every paragraph (`--fs-text`, `--lh-text`).
- **Project pages (desktop):** image left, text column right: category level with the image's top
  edge, then title, description and facts. The fact rows share whatever height is left (tight to
  roomy), so the last rule always meets the image's bottom edge. The image is sized so the whole page
  fits the window without scrolling where possible. If the text can't fit beside the image even with
  the rows at their tightest, the page switches to the stacked layout (as on phones). All decided in
  `js/slider.js` on load and on every resize. Arrows always visible under the image, counter right.
- **No short last lines:** `js/typeset.js` ties the last three words of every paragraph together,
  so a paragraph's final line never has fewer than three words at any window size.
- **Enlarged image:** hover magnification 180% (`ZOOM` in `js/lightbox.js`).
