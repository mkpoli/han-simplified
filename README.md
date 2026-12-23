# 簡化字譜 · Simplified Han Compared

A Glyph Atlas site comparing Han-character simplification schemes as printed, with every claim tied to a photographed book page.

- Site: `https://hans.glyphatlas.org`
- Plan: [PLAN.md](./PLAN.md)
- Licence: code under [MIT](./LICENSE); compiled data under CC BY-SA 4.0; page scans retain the rights of their sources.

## Search index

`static/data/search-index.json` holds IDS and readings for every encoded character. Rebuild it after adding characters:

```sh
bun scripts/build-search-index.ts <Unihan_Readings.txt> <ids-corpus.json.gz>
```

Readings come from [Unihan 18.0.0](https://www.unicode.org/Public/18.0.0/ucd/Unihan.zip) (Unicode License v3). IDS come from the public-domain [BabelStone IDS](https://www.babelstone.co.uk/CJK/IDS.TXT) rows (2025-06-27) of the `ids-input` corpus.

## Page images

`scripts/ingest-pages.ts` turns a source PDF into the WebP pages of an edition and fills `data/pages.tsv` and `data/media-manifest.tsv`. A scanned PDF has its page scans extracted; a born-digital one is rendered with `--render <dpi>`:

```sh
bun scripts/ingest-pages.ts --edition jp-2010-bunka --pdf <path> --render 300 --out-dir <dir>
```

`--out-dir` keeps the files locally, and `--upload` sends them to the `han-simplified` R2 bucket.
