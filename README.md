# Seizure Watch Dashboard

A one-page dashboard of drug and contraband seizures compiled from open-source news by
[Seizure Watch](https://github.com/glretief-ux/Seizure-watch-).

- Filters by period, category and country
- Interactive route map: tap a circle or line to open the news articles
- Weekly trends, rising countries, priority cases and data completeness

## The data

`data/seizures.csv` is a **fixed snapshot taken on 26 November 2026**. It does not update by itself.

It differs from the main Seizure Watch page in one way: the risk score and band no longer count
the "Repeat vessel or container" flag on events that do not truly repeat.

Details are extracted automatically and can be wrong or incomplete. Check the source article.

## Turn on the website

On GitHub: **Settings → Pages → Deploy from a branch → `main` / `(root)` → Save**.

## Credits

- [D3](https://d3js.org) 7.9.2, ISC licence (`vendor/d3-LICENSE`)
- Map shapes from [Natural Earth](https://www.naturalearthdata.com) via
  [world-atlas](https://github.com/topojson/world-atlas)
