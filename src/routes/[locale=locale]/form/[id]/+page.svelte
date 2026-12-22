<script lang="ts">
  import { goto } from '$app/navigation'
  import { page } from '$app/state'
  import DictionaryToggle from '$lib/components/DictionaryToggle.svelte'
  import GlyphCrop from '$lib/components/GlyphCrop.svelte'
  import { editionGlyphRotation } from '$lib/crop'
  import IdsGlyph from '$lib/components/IdsGlyph.svelte'
  import { sectionLabel } from '$lib/data/forms'
  import { schemeLang, type SchemeState } from '$lib/data/schema'
  import {
    isDictionaryScheme,
    kindBadgeClass,
    parseIncludeDictionaries,
  } from '$lib/data/schemes'
  import { href, t } from '$lib/t'

  let { data } = $props()

  const includeDictionaries = $derived(
    parseIncludeDictionaries(page.url.searchParams.get('dicts')),
  )
  const dictionaryCount = $derived(
    new Set(
      data.profiles.flatMap((p) =>
        p.appearances.filter((a) => isDictionaryScheme(a.scheme)).map((a) => a.scheme.id),
      ),
    ).size,
  )

  function toggleDictionaries(next: boolean) {
    const url = new URL(page.url)
    if (next) url.searchParams.set('dicts', '1')
    else url.searchParams.delete('dicts')
    void goto(`${url.pathname}${url.search}`, { keepFocus: true, noScroll: true })
  }

  function stateBadgeClass(state: SchemeState): string {
    if (state === 'checked') return 'ga-badge ga-badge--checked'
    if (state === 'transcribed') return 'ga-badge ga-badge--transcribed'
    return 'ga-badge ga-badge--listed'
  }

  function charHref(ch: string): string {
    return href(`/char/${encodeURIComponent(ch)}`)
  }

  function formHref(id: string): string {
    return href(`/form/${encodeURIComponent(id)}`)
  }

  const displayLabel = $derived(data.rendered.text || data.rendered.ids || data.formId)
</script>

<svelte:head>
  <title>{displayLabel} · {t('app.name')}</title>
  <meta name="description" content={t('app.description')} />
</svelte:head>

<div class="page stack">
  <nav class="crumb" aria-label={t('nav.navigation')}>
    <a class="text-link" href={href('/schemes')}>{t('nav.schemes')}</a>
    <span aria-hidden="true">/</span>
    <span class="mono">{data.formId}</span>
  </nav>

  <header class="form-head">
    {#if data.crop}
      <div class="crop-frame">
        <GlyphCrop
          imageKey={data.crop.imageKey}
          pageWidth={data.crop.pageWidth}
          pageHeight={data.crop.pageHeight}
          x={data.crop.sighting.x}
          y={data.crop.sighting.y}
          w={data.crop.sighting.w}
          h={data.crop.sighting.h}
          alt={displayLabel}
          height={64}
          rotate={editionGlyphRotation(data.crop.sighting.edition)}
        />
      </div>
    {/if}

    <div class="form-title">
      {#if data.rendered.isEncoded && data.rendered.text}
        <h1 class="form-glyph" lang="zh-Hant">
          <a class="glyph-link" href={charHref(data.rendered.text)}>{data.rendered.text}</a>
        </h1>
      {:else if data.rendered.ids}
        <h1 class="form-ids-title"><IdsGlyph ids={data.rendered.ids} size={52} /></h1>
      {:else}
        <h1 class="form-id-title mono">{data.formId}</h1>
      {/if}

      <div class="form-meta">
        {#if data.rendered.text || data.rendered.ids}
          <span class="mono">{data.formId}</span>
        {/if}
        {#if data.form?.codepoint}
          <span class="mono muted">{data.form.codepoint}</span>
        {:else}
          <span class="ga-badge">{t('book.unencoded')}</span>
        {/if}
        {#if data.form?.ids && data.rendered.isEncoded}
          <span class="muted">{data.form.ids}</span>
        {/if}
      </div>
      {#if dictionaryCount > 0}
        <DictionaryToggle
          checked={includeDictionaries}
          count={dictionaryCount}
          onchange={toggleDictionaries}
        />
      {/if}
    </div>
  </header>

  {#if data.profiles.length === 0}
    <section class="empty-box">
      <p>{t('char.notListed')}</p>
      <a class="text-link" href={href('/schemes')}>{t('nav.schemes')}</a>
    </section>
  {:else}
    {#each data.profiles as profile (profile.head.id)}
      <section class="head-section stack" id={profile.head.id}>
        <div class="head-banner">
          <span class="head-label">{t('char.head')}</span>
          {#if profile.head.text}
            <a class="head-char" href={charHref(profile.head.text)} lang="zh-Hant">
              {profile.head.text}
            </a>
          {:else if profile.head.ids}
            <span class="head-char">{profile.head.ids}</span>
          {:else}
            <span class="mono">{profile.head.form}</span>
          {/if}
          {#if profile.head.cp}
            <span class="mono muted">{profile.head.cp}</span>
          {/if}
        </div>

        <div class="scheme-grid">
          {#each profile.appearances.filter((a) => includeDictionaries || !isDictionaryScheme(a.scheme)) as appearance (appearance.scheme.id)}
            {@const scheme = appearance.scheme}
            {@const lang = schemeLang(scheme)}
            <article class="scheme-card">
              <header class="card-head">
                <div class="card-title">
                  <span class="mono year">{scheme.year}</span>
                  <a class="text-link" href={href(`/scheme/${scheme.id}`)} {lang}>
                    {scheme.title}
                  </a>
                </div>
                <div class="badges">
                  <span class={stateBadgeClass(scheme.state)}>
                    {#if scheme.state === 'checked'}✓ {/if}{t(`state.${scheme.state}`)}
                  </span>
                  <span class={kindBadgeClass(scheme.kind)}>
                    {#if scheme.kind === 'adopted'}<span class="ga-badge__dot" aria-hidden="true"></span>{/if}{t(`scheme.kind.${scheme.kind}`)}
                  </span>
                </div>
              </header>

              <ul class="entry-list">
                {#each appearance.entries as item (item.entry.id)}
                  <li class="entry-item">
                    <div class="forms-row">
                      {#if item.unchanged}
                        <span class="entry-glyph" {lang}>
                          {item.formRendered.text || item.formRendered.ids || t('book.unencoded')}
                        </span>
                        <span class="ga-badge">{t('char.unchanged')}</span>
                      {:else}
                        <span class="bases">
                          {#each item.bases as base, i (`${base.formId}-${i}`)}
                            {#if i > 0}<span class="sep" aria-hidden="true">·</span>{/if}
                            {#if base.rendered.isEncoded && base.rendered.text}
                              <a
                                class="form-link"
                                href={charHref(base.rendered.text)}
                                lang={base.lang || lang}
                              >
                                {base.rendered.text}
                              </a>
                            {:else if base.rendered.ids}
                              <a class="form-link form-ids" href={formHref(base.formId)}>
                                <IdsGlyph ids={base.rendered.ids} size={24} />
                              </a>
                            {:else}
                              <a class="form-link form-ids" href={formHref(base.formId)}>
                                {base.formId}
                              </a>
                            {/if}
                          {/each}
                        </span>
                        <span class="arrow" aria-hidden="true">→</span>
                        {#if item.formRendered.isEncoded && item.formRendered.text}
                          <a
                            class="entry-glyph form-link"
                            href={charHref(item.formRendered.text)}
                            {lang}
                          >
                            {item.formRendered.text}
                          </a>
                        {:else if item.formRendered.ids}
                          <a class="form-link form-ids" href={formHref(item.entry.form)}>
                            <IdsGlyph ids={item.formRendered.ids} size={28} />
                          </a>
                        {:else}
                          <a class="form-link form-ids" href={formHref(item.entry.form)}>
                            {t('book.unencoded')}
                          </a>
                        {/if}
                      {/if}
                    </div>

                    <div class="entry-meta">
                      {#if item.entry.section}
                        <span {lang}>{sectionLabel(item.entry.section)}</span>
                      {/if}
                      {#if item.entry.kind !== 'character'}
                        <span class="ga-badge">{t(`book.kind.${item.entry.kind}`)}</span>
                      {/if}
                      {#if item.entry.condition}
                        <span class="condition" {lang}>{item.entry.condition}</span>
                      {/if}
                      {#if item.pages.length > 0}
                        <span class="page-links">
                          {#each item.pages as p (`${p.edition}-${p.page}`)}
                            <a
                              class="page-link mono"
                              href={href(`/scheme/${scheme.id}/page/${p.page}?entry=${encodeURIComponent(item.entry.id)}`)}
                            >
                              p.{p.page}
                            </a>
                          {/each}
                        </span>
                      {/if}
                    </div>

                    {#if item.entry.footnote}
                      <p class="footnote" {lang}>{item.entry.footnote}</p>
                    {/if}
                  </li>
                {/each}
              </ul>
            </article>
          {/each}
        </div>
      </section>
    {/each}
  {/if}
</div>

<style>
  .crumb {
    display: flex;
    align-items: center;
    gap: 0.4rem;
    font-size: 0.875rem;
    color: var(--muted);
  }

  .form-head {
    display: flex;
    align-items: center;
    gap: 1rem;
    flex-wrap: wrap;
    padding-bottom: 0.75rem;
    border-bottom: 1px solid var(--border);
  }

  .crop-frame {
    padding: 0.35rem;
    border: 1px solid var(--border);
    border-radius: var(--radius-md, 6px);
    background: var(--surface);
    display: inline-flex;
    align-items: center;
    justify-content: center;
  }

  .form-title {
    display: flex;
    flex-direction: column;
    gap: 0.4rem;
  }

  .form-glyph {
    margin: 0;
    font-size: clamp(2.5rem, 6vw, 3.5rem);
    line-height: 1.1;
    font-weight: 400;
  }

  .form-ids-title {
    margin: 0;
    font-size: clamp(1.5rem, 4vw, 2.25rem);
    line-height: 1.2;
    font-weight: 400;
  }

  .form-id-title {
    margin: 0;
    font-size: 1.5rem;
    line-height: 1.2;
    font-weight: 500;
  }

  .glyph-link {
    color: var(--ink);
    text-decoration: none;
  }

  .glyph-link:hover {
    text-decoration: underline;
  }

  .form-meta {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.5rem;
    font-size: 0.875rem;
  }

  .empty-box {
    padding: 1.5rem;
    border: 1px solid var(--border);
    border-radius: var(--radius-md, 6px);
    background: var(--surface);
    display: flex;
    flex-direction: column;
    gap: 0.5rem;
    align-items: flex-start;
  }

  .empty-box p {
    margin: 0;
    color: var(--muted);
  }

  .head-banner {
    display: flex;
    align-items: baseline;
    gap: 0.6rem;
    padding-bottom: 0.35rem;
    border-bottom: 1px solid var(--border);
  }

  .head-label {
    font-size: 0.75rem;
    text-transform: uppercase;
    letter-spacing: 0.05em;
    color: var(--muted);
  }

  .head-char {
    font-size: 1.5rem;
    color: var(--ink);
    text-decoration: none;
  }

  .head-char:hover {
    text-decoration: underline;
  }

  .scheme-grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(20rem, 1fr));
    gap: 1rem;
  }

  .scheme-card {
    border: 1px solid var(--border);
    border-radius: var(--radius-md, 6px);
    background: var(--surface);
    padding: 0.9rem 1rem;
    display: flex;
    flex-direction: column;
    gap: 0.75rem;
  }

  .card-head {
    display: flex;
    flex-direction: column;
    gap: 0.4rem;
    border-bottom: 1px solid var(--border);
    padding-bottom: 0.55rem;
  }

  .card-title {
    display: flex;
    align-items: baseline;
    gap: 0.5rem;
    font-size: 0.95rem;
  }

  .year {
    color: var(--muted);
    font-size: 0.85rem;
  }

  .badges {
    display: flex;
    flex-wrap: wrap;
    gap: 0.35rem;
  }

  .entry-list {
    list-style: none;
    margin: 0;
    padding: 0;
    display: flex;
    flex-direction: column;
    gap: 0.65rem;
  }

  .entry-item {
    display: flex;
    flex-direction: column;
    gap: 0.35rem;
  }

  .forms-row {
    display: flex;
    align-items: baseline;
    flex-wrap: wrap;
    gap: 0.5rem;
    font-size: 1.5rem;
    line-height: 1.25;
  }

  .bases {
    display: inline-flex;
    align-items: baseline;
    gap: 0.25rem;
  }

  .sep,
  .arrow {
    color: var(--muted);
    font-size: 1rem;
  }

  .form-link {
    color: var(--ink);
    text-decoration: none;
  }

  .form-link:hover {
    text-decoration: underline;
  }

  .form-ids {
    font-size: 1.1rem;
  }

  .entry-meta {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.45rem;
    font-size: 0.8rem;
    color: var(--muted);
  }

  .condition {
    color: var(--ink);
  }

  .page-links {
    display: inline-flex;
    gap: 0.35rem;
    margin-inline-start: auto;
  }

  .page-link {
    padding: 0.1rem 0.4rem;
    border: 1px solid var(--border);
    border-radius: var(--radius-sm, 4px);
    color: var(--ink);
    text-decoration: none;
    font-size: 0.75rem;
  }

  .page-link:hover {
    border-color: var(--ink);
  }

  .footnote {
    margin: 0;
    font-size: 0.8rem;
    color: var(--muted);
    line-height: 1.45;
  }
</style>
