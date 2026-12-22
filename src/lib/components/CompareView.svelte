<script lang="ts">
  import { goto, replaceState } from '$app/navigation'
  import DictionaryToggle from '$lib/components/DictionaryToggle.svelte'
  import GlyphCrop from '$lib/components/GlyphCrop.svelte'
  import { editionGlyphRotation } from '$lib/crop'
  import {
    COMPARE_FILTERS,
    availableCompareSchemes,
    buildCompareClusters,
    compareClusterHeight,
    compareNodeY,
    filterCompareClusters,
    type CompareFilter,
    type CompareFormNode,
  } from '$lib/data/compare'
  import type { SchemeBundle } from '$lib/data/forms'
  import { schemeLang } from '$lib/data/schema'
  import { ACTIVE_DICTIONARY_IDS, SCHEME_BY_ID } from '$lib/data/schemes'
  import {
    VIEW_MODES,
    type HeadSummary,
    type HeadsPayload,
    type ViewMode,
  } from '$lib/data/table'
  import { href, t } from '$lib/t'

  interface Props {
    leftId: string
    rightId: string
    heads: HeadsPayload
    leftBundle: SchemeBundle
    rightBundle: SchemeBundle
    initialFilter: CompareFilter
    initialView: ViewMode
    initialQuery: string
    initialIncludeDictionaries?: boolean
  }

  let {
    leftId,
    rightId,
    heads,
    leftBundle,
    rightBundle,
    initialFilter,
    initialView,
    initialQuery,
    initialIncludeDictionaries = false,
  }: Props = $props()

  // svelte-ignore state_referenced_locally
  let filter = $state<CompareFilter>(initialFilter)
  // svelte-ignore state_referenced_locally
  let view = $state<ViewMode>(initialView)
  // svelte-ignore state_referenced_locally
  let query = $state(initialQuery)
  // svelte-ignore state_referenced_locally
  let includeDictionaries = $state<boolean>(initialIncludeDictionaries)
  let limit = $state(60)

  $effect(() => {
    filter = initialFilter
    view = initialView
    query = initialQuery
    includeDictionaries = initialIncludeDictionaries
    limit = 60
  })

  const selectableSchemes = $derived(availableCompareSchemes(includeDictionaries))

  const leftScheme = $derived(SCHEME_BY_ID.get(leftId))
  const rightScheme = $derived(SCHEME_BY_ID.get(rightId))
  const leftLang = $derived(leftScheme ? schemeLang(leftScheme) : 'zh-Hans')
  const rightLang = $derived(rightScheme ? schemeLang(rightScheme) : 'zh-Hans')

  const allClusters = $derived(buildCompareClusters(heads, leftBundle, rightBundle))
  const filtered = $derived(filterCompareClusters(allClusters, filter, query))
  const visible = $derived(filtered.slice(0, limit))

  function navigatePair(nextLeft: string, nextRight: string) {
    const params = new URLSearchParams()
    if (filter !== 'complex') params.set('filter', filter)
    if (view !== 'type') params.set('view', view)
    if (query.trim()) params.set('q', query.trim())
    if (includeDictionaries) params.set('dicts', '1')
    const qs = params.toString()
    void goto(href(`/compare/${nextLeft}/${nextRight}${qs ? `?${qs}` : ''}`), {
      keepFocus: true,
      noScroll: true,
    })
  }

  function setIncludeDictionaries(next: boolean) {
    includeDictionaries = next
    if (typeof window === 'undefined') return
    const url = new URL(window.location.href)
    if (next) url.searchParams.set('dicts', '1')
    else url.searchParams.delete('dicts')
    try {
      replaceState(url, {})
    } catch {
      // ignore during hydration
    }
  }

  function swapPair() {
    navigatePair(rightId, leftId)
  }

  function headHref(h: HeadSummary): string {
    return h.text ? href(`/char/${encodeURIComponent(h.text)}`) : href(`/form/${encodeURIComponent(h.form)}`)
  }

  function nodeHref(schemeId: string, node: CompareFormNode): string | null {
    if (node.absent || !node.entryId) return null
    if (node.sighting) {
      return href(`/scheme/${schemeId}/page/${node.sighting.page}?entry=${encodeURIComponent(node.entryId)}`)
    }
    return node.rendered.isEncoded && node.rendered.text
      ? href(`/char/${encodeURIComponent(node.rendered.text)}`)
      : href(`/form/${encodeURIComponent(node.formId)}`)
  }
</script>

<div class="page stack compare-page">
  <header class="compare-controls">
    <div class="pair-row">
      <label class="picker">
        <span class="picker-label">{t('compare.left')}</span>
        <select
          class="ga-input"
          value={leftId}
          onchange={(e) => navigatePair((e.currentTarget as HTMLSelectElement).value, rightId)}
        >
          {#each selectableSchemes as sid (sid)}
            {@const sch = SCHEME_BY_ID.get(sid)}
            <option value={sid}>{sch ? `${sch.year} ${sch.title}` : sid}</option>
          {/each}
        </select>
      </label>

      <button type="button" class="ga-button swap-btn" onclick={swapPair} aria-label={t('compare.swap')}>
        ⇄
      </button>

      <label class="picker">
        <span class="picker-label">{t('compare.right')}</span>
        <select
          class="ga-input"
          value={rightId}
          onchange={(e) => navigatePair(leftId, (e.currentTarget as HTMLSelectElement).value)}
        >
          {#each selectableSchemes as sid (sid)}
            {@const sch = SCHEME_BY_ID.get(sid)}
            <option value={sid}>{sch ? `${sch.year} ${sch.title}` : sid}</option>
          {/each}
        </select>
      </label>

      <DictionaryToggle
        checked={includeDictionaries}
        count={ACTIVE_DICTIONARY_IDS.length}
        onchange={setIncludeDictionaries}
      />

      <div class="segmented" role="group" aria-label={t('table.view')}>
        {#each VIEW_MODES as mode (mode)}
          <button
            type="button"
            class="seg-btn"
            class:is-active={view === mode}
            aria-pressed={view === mode}
            onclick={() => (view = mode)}
          >
            {t(`table.view.${mode}`)}
          </button>
        {/each}
      </div>
    </div>

    <div class="filter-row">
      <div class="chip-row" role="group" aria-label={t('page.graphTitle')}>
        {#each COMPARE_FILTERS as f (f)}
          <button
            type="button"
            class="ga-chip"
            aria-pressed={filter === f}
            onclick={() => {
              filter = f
              limit = 60
            }}
          >
            {t(`compare.filter.${f}`)}
          </button>
        {/each}
      </div>

      <input
        class="ga-input q-input"
        type="search"
        bind:value={query}
        placeholder={t('compare.searchPlaceholder')}
        aria-label={t('table.searchLabel')}
      />

      <span class="mono muted count">{t('compare.clusterCount', { n: filtered.length })}</span>
    </div>
  </header>

  {#if visible.length === 0}
    <div class="ga-empty">
      <span class="ga-empty__mark" aria-hidden="true">·</span>
      <h2 class="ga-empty__title">{t('compare.empty')}</h2>
    </div>
  {:else}
    <div class="cluster-grid">
      {#each visible as cluster (cluster.id)}
        {@const h = compareClusterHeight(cluster)}
        <article class="cluster-card" style:--stack-h="{h}px">
          <span class="col-cap col-left mono">{leftScheme?.year ?? leftId}</span>
          <span class="col-cap col-mid">{t('char.head')}</span>
          <span class="col-cap col-right mono">{rightScheme?.year ?? rightId}</span>

          <div class="node-stack col-left" style:--rows={cluster.leftNodes.length}>
            {#each cluster.leftNodes as node (node.formId)}
              {@const link = nodeHref(leftId, node)}
              {#if node.absent}
                <span class="node is-absent" title={t('table.notListed')}>·</span>
              {:else if link}
                <a class="node is-left" href={link} lang={leftLang} title={node.condition || node.footnote || undefined}>
                  {#if (view === 'photo' || view === 'both') && node.sighting && node.page}
                    <GlyphCrop
                      imageKey={node.page.image_key}
                      pageWidth={node.page.width}
                      pageHeight={node.page.height}
                      x={node.sighting.x}
                      y={node.sighting.y}
                      w={node.sighting.w}
                      h={node.sighting.h}
                      alt={node.rendered.text || node.rendered.ids || node.formId}
                      height={30}
                      rotate={editionGlyphRotation(node.sighting.edition)}
                    />
                  {/if}
                  {#if view === 'type' || view === 'both' || !node.sighting}
                    <span class="glyph">{node.rendered.text || node.rendered.ids || t('book.unencoded')}</span>
                  {/if}
                </a>
              {:else}
                <span class="node is-left" lang={leftLang}>
                  {node.rendered.text || node.rendered.ids || t('book.unencoded')}
                </span>
              {/if}
            {/each}
          </div>

          <svg class="edges edges-left" viewBox={`0 0 64 ${h}`} preserveAspectRatio="none" aria-hidden="true">
            {#each cluster.leftEdges as e, i (`l-${i}`)}
              {@const y1 = compareNodeY(e.fromIdx, cluster.leftNodes.length, h)}
              {@const y2 = compareNodeY(e.toIdx, cluster.headNodes.length, h)}
              {@const isAbsent = cluster.leftNodes[e.fromIdx]?.absent}
              <path
                d={`M 0 ${y1} C 32 ${y1}, 32 ${y2}, 64 ${y2}`}
                class="edge"
                class:edge-left={!e.sameForm && !isAbsent}
                class:edge-same={e.sameForm}
                class:edge-absent={isAbsent}
                class:edge-limited={e.limited}
                vector-effect="non-scaling-stroke"
              />
            {/each}
          </svg>

          <div class="node-stack col-mid" style:--rows={cluster.headNodes.length}>
            {#each cluster.headNodes as head (head.id)}
              <a class="node is-head" href={headHref(head)} lang="zh-Hant">
                <span class="glyph">{head.text || head.ids || head.form}</span>
              </a>
            {/each}
          </div>

          <svg class="edges edges-right" viewBox={`0 0 64 ${h}`} preserveAspectRatio="none" aria-hidden="true">
            {#each cluster.rightEdges as e, i (`r-${i}`)}
              {@const y1 = compareNodeY(e.fromIdx, cluster.headNodes.length, h)}
              {@const y2 = compareNodeY(e.toIdx, cluster.rightNodes.length, h)}
              {@const isAbsent = cluster.rightNodes[e.toIdx]?.absent}
              <path
                d={`M 0 ${y1} C 32 ${y1}, 32 ${y2}, 64 ${y2}`}
                class="edge"
                class:edge-right={!e.sameForm && !isAbsent}
                class:edge-same={e.sameForm}
                class:edge-absent={isAbsent}
                class:edge-limited={e.limited}
                vector-effect="non-scaling-stroke"
              />
            {/each}
          </svg>

          <div class="node-stack col-right" style:--rows={cluster.rightNodes.length}>
            {#each cluster.rightNodes as node (node.formId)}
              {@const link = nodeHref(rightId, node)}
              {#if node.absent}
                <span class="node is-absent" title={t('table.notListed')}>·</span>
              {:else if link}
                <a class="node is-right" href={link} lang={rightLang} title={node.condition || node.footnote || undefined}>
                  {#if (view === 'photo' || view === 'both') && node.sighting && node.page}
                    <GlyphCrop
                      imageKey={node.page.image_key}
                      pageWidth={node.page.width}
                      pageHeight={node.page.height}
                      x={node.sighting.x}
                      y={node.sighting.y}
                      w={node.sighting.w}
                      h={node.sighting.h}
                      alt={node.rendered.text || node.rendered.ids || node.formId}
                      height={30}
                      rotate={editionGlyphRotation(node.sighting.edition)}
                    />
                  {/if}
                  {#if view === 'type' || view === 'both' || !node.sighting}
                    <span class="glyph">{node.rendered.text || node.rendered.ids || t('book.unencoded')}</span>
                  {/if}
                </a>
              {:else}
                <span class="node is-right" lang={rightLang}>
                  {node.rendered.text || node.rendered.ids || t('book.unencoded')}
                </span>
              {/if}
            {/each}
          </div>
        </article>
      {/each}
    </div>

    {#if filtered.length > visible.length}
      <div class="more-wrap">
        <button type="button" class="ga-button" onclick={() => (limit += 60)}>
          {t('compare.loadMore', { n: filtered.length - visible.length })}
        </button>
      </div>
    {/if}
  {/if}
</div>

<style>
  .compare-controls {
    display: flex;
    flex-direction: column;
    gap: 0.75rem;
    padding-bottom: 0.75rem;
    border-bottom: 1px solid var(--border);
  }

  .pair-row,
  .filter-row {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.6rem;
  }

  .picker {
    display: inline-flex;
    align-items: center;
    gap: 0.4rem;
    font-size: 0.875rem;
  }

  .picker-label {
    color: var(--muted);
    font-size: 0.8rem;
    white-space: nowrap;
  }

  .swap-btn {
    padding-inline: 0.6rem;
  }

  .segmented {
    display: inline-flex;
    border: 1px solid var(--border);
    border-radius: var(--radius-sm, 4px);
    overflow: hidden;
    margin-inline-start: auto;
  }

  .seg-btn {
    border: 0;
    background: transparent;
    color: var(--muted);
    padding: 0.35rem 0.65rem;
    font-size: 0.8rem;
    cursor: pointer;
  }

  .seg-btn.is-active {
    background: var(--surface-alt, var(--surface));
    color: var(--ink);
    font-weight: 600;
  }

  .chip-row {
    display: flex;
    flex-wrap: wrap;
    gap: 0.35rem;
  }

  .q-input {
    max-inline-size: 14rem;
  }

  .count {
    margin-inline-start: auto;
    font-size: 0.8rem;
  }

  .cluster-grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(min(100%, 22rem), 1fr));
    gap: 0.9rem;
  }

  .cluster-card {
    display: grid;
    grid-template-columns:
      minmax(0, 1fr)
      minmax(2rem, 3.5rem)
      minmax(2.6rem, max-content)
      minmax(2rem, 3.5rem)
      minmax(0, 1fr);
    grid-template-rows: auto 1fr;
    row-gap: 0.35rem;
    align-items: center;
    justify-items: center;
    border: 1px solid var(--border);
    border-radius: var(--radius-md, 6px);
    background: var(--surface);
    padding: 0.75rem 0.65rem;
  }

  .col-cap {
    grid-row: 1;
    font-size: 0.7rem;
    color: var(--muted);
    line-height: 1.2;
  }

  .col-left {
    grid-column: 1;
  }

  .edges-left {
    grid-column: 2;
  }

  .col-mid {
    grid-column: 3;
  }

  .edges-right {
    grid-column: 4;
  }

  .col-right {
    grid-column: 5;
  }

  .node-stack {
    grid-row: 2;
    display: grid;
    grid-template-rows: repeat(var(--rows, 1), minmax(0, 1fr));
    place-items: center;
    inline-size: 100%;
    block-size: var(--stack-h);
  }

  .node {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 0.3rem;
    min-inline-size: 2.3rem;
    max-inline-size: 100%;
    min-block-size: 2.2rem;
    padding: 0.15rem 0.4rem;
    border: 1px solid var(--border);
    border-radius: var(--radius-sm, 4px);
    background: var(--bg, transparent);
    color: var(--ink);
    text-decoration: none;
    font-size: 1.25rem;
    line-height: 1;
    white-space: nowrap;
  }

  a.node:hover {
    border-color: var(--ink);
  }

  .node.is-head {
    font-weight: 500;
  }

  .node.is-absent {
    border: 1px dashed var(--border);
    color: var(--muted);
    opacity: 0.65;
  }

  .edges {
    grid-row: 2;
    display: block;
    inline-size: 100%;
    block-size: var(--stack-h);
    align-self: center;
    overflow: visible;
  }

  .edge {
    fill: none;
    stroke-width: 1.75;
    stroke: var(--muted);
  }

  .edge-left {
    stroke: var(--tag-language-ink, #154c8a);
  }

  .edge-right {
    stroke: var(--tag-form-ink, #5c318a);
  }

  .edge-same {
    stroke: var(--ink);
    opacity: 0.55;
  }

  .edge-absent {
    stroke: var(--border);
    stroke-width: 1;
    stroke-dasharray: 3 3;
    opacity: 0.5;
  }

  .edge-limited {
    stroke-dasharray: 5 3;
  }

  .more-wrap {
    display: flex;
    justify-content: center;
    padding-block: 0.5rem;
  }
</style>
