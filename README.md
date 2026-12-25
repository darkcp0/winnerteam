# WinerTeam — Arabic medicine and treatment guide

Static site, no build step: `index.html` + `style.css` + `app.js`. GitHub Pages serves branch `main` from the repo root, so the live site is https://darkcp0.github.io/winnerteam/ — commit to `main` and it redeploys in about a minute.

## Where the content lives

`app.js` fetches four JSON files on load. These are the only files to edit for content.

| File | Holds |
|---|---|
| `products.json` | one record per medicine: `id`, `name` (ar/fr/en), `price`, `currency`, `image`, `keywords` (search words per language), `order` |
| `conditions.json` | one record per treatment group: `id`, `title` (ar/darija/fr/en), `category`, `cards` (image file names), `products` (ids of the medicines in the group), `keywords`, `body` (the owner's text, verbatim), `days` |
| `categories.json` | the home-page row titles, in display order: `id`, `title` (ar/darija/fr/en) |
| `i18n.json` | every UI string, per language: `ar`, `darija`, `fr`, `en` |

Images live in `images/` and are referenced by file name only.

## Adding a medicine

Add one object to `products.json`, put its photo in `images/`, and that is the whole job — no code change:

```json
{
  "id": "new-product",
  "name": { "ar": "…", "fr": "…", "en": "…" },
  "price": 250,
  "currency": "DH",
  "image": "images/image-xxxxxxxx.jpg",
  "keywords": { "ar": ["…"], "fr": ["…"], "en": ["…"] },
  "order": 11
}
```

`order` sets its place in the "الأدوية" row on the home page, which lists every medicine in that order, side by side. To put a medicine inside a treatment group, add its `id` to that group's `products` array in `conditions.json` — only when the owner's own text names it as part of that group.

## Adding a treatment group

Add one object to `conditions.json` with the same shape as the existing ones, set `category` to one of the ids in `categories.json`, list its card images in `cards`, and put the owner's text into `body` exactly as he wrote it. Leave `body` empty when he has not sent text; the page then shows the cards only.

## Rules the site follows

- The owner's text is verbatim: never correct his spelling or wording, and never add health claims of your own.
- No disclaimer or medical-advice line appears anywhere on the site; he asked for the ones that were there to be removed, and nothing replaces them.
- A product is linked to a group only where his own text names it.
- The UI language (ar / darija / fr / en) is independent of the search, which matches keywords in all four.

## Note for whoever continues this

The site name is WinerTeam, settled by the owner. The artwork he sent carries a "wineRteam" watermark: leave his images untouched and do not raise the mismatch on the site.
