<script lang="ts">
  import { replaceState } from '$app/navigation'
  import { onMount, untrack } from 'svelte'
  import { page } from '$app/state'
  import Seo from '$lib/components/Seo.svelte'
  import GlyphCrop from '$lib/components/GlyphCrop.svelte'
  import { editionGlyphRotation } from '$lib/crop'
  import IdsGlyph from '$lib/components/IdsGlyph.svelte'
  import type { SchemeBundle } from '$lib/data/forms'
  import { schemeLang } from '$lib/data/schema'
  import {
    AVAILABLE_SCHEME_IDS,
    AVAILABLE_SCHEMES,
    kindBadgeClass,
    SCHEME_BY_ID,
  } from '$lib/data/schemes'
  import {
    COLUMN_PRESETS,
    TABLE_FILTERS,
    VIEW_MODES,
    detectPreset,
    indexSchemeBundle,
    matchesSearchQuery,
    matchesTableFilter,
    resolveCell,
    schemesForPreset,
    serializeColsParam,
    type ColumnPreset,
    type HeadSummary,
    type SchemeIndex,
    type SearchIndexPayload,
    type TableFilter,
    type ViewMode,
  } from '$lib/data/table'
  import { href, t } from '$lib/t'

  let { data } = $props()

  // svelte-ignore state_referenced_locally
  let selectedCols = $state<string[]>([...data.cols])
  // svelte-ignore state_referenced_locally
  let filter = $state<TableFilter>(data.filter)
  // svelte-ignore state_referenced_locally
  let view = $state<ViewMode>(data.view)
  // svelte-ignore state_referenced_locally
  let query = $state(data.q)
  // svelte-ignore state_referenced_locally
  let bundleCache = $state<Record<string, SchemeBundle>>({ ...data.bundles })
  // svelte-ignore state_referenced_locally
  let searchIndex = $state<SearchIndexPayload | null>(data.initialSearchIndex)
  let loadingSearch = $state(false)
  let colsMenuEl = $state<HTMLDivElement | undefined>(undefined)
  let selectAllEl = $state<HTMLInputElement | undefined>(undefined)
  let lastToggledIdx = $state<number | null>(null)

  // Virtual scroll state
  const ROW_HEIGHT = 60
  const OVERSCAN = 10
  let scrollerEl = $state<HTMLDivElement | undefined>(undefined)
  let scrollTop = $state(0)
  let viewportHeight = $state(680)

  $effect(() => {
    selectedCols = [...data.cols]
    filter = data.filter
    view = data.view
    query = data.q
    const incoming = data.bundles
    untrack(() => {
      const missing = Object.keys(incoming).some((k) => !bundleCache[k])
      if (missing) bundleCache = { ...bundleCache, ...incoming }
    })
    if (data.initialSearchIndex) searchIndex = data.initialSearchIndex
  })

  const visibleCols = $derived(selectedCols)
  const selectedSet = $derived(new Set(selectedCols))
  const activePreset = $derived(detectPreset(selectedCols))
  const allSelected = $derived(selectedCols.length === AVAILABLE_SCHEME_IDS.length)
  const someSelected = $derived(
    selectedCols.length > 0 && selectedCols.length < AVAILABLE_SCHEME_IDS.length,
  )

  $effect(() => {
    if (selectAllEl) selectAllEl.indeterminate = someSelected
  })

  const indexes = $derived.by(() => {
    const map = new Map<string, SchemeIndex>()
    for (const [id, bundle] of Object.entries(bundleCache)) {
      map.set(id, indexSchemeBundle(bundle))
    }
    return map
  })

  const filteredHeads = $derived.by(() => {
    const list: HeadSummary[] = []
    for (const h of data.heads.heads) {
      if (!matchesTableFilter(h, visibleCols, indexes, filter)) continue
      if (query.trim() && !matchesSearchQuery(h, visibleCols, indexes, query, searchIndex)) continue
      list.push(h)
    }
    return list
  })

  const totalRows = $derived(filteredHeads.length)
  const startIdx = $derived(Math.max(0, Math.floor(scrollTop / ROW_HEIGHT) - OVERSCAN))
  const visibleCount = $derived(Math.ceil(viewportHeight / ROW_HEIGHT) + OVERSCAN * 2)
  const endIdx = $derived(Math.min(totalRows, startIdx + visibleCount))
  const visibleRows = $derived(filteredHeads.slice(startIdx, endIdx))
  const padTop = $derived(startIdx * ROW_HEIGHT)
  const padBottom = $derived(Math.max(0, (totalRows - endIdx) * ROW_HEIGHT))

  async function ensureSchemeBundles(cols: string[]) {
    const missing = cols.filter((id) => !bundleCache[id])
    if (missing.length === 0) return
    const loaded = await Promise.all(
      missing.map(async (id) => {
        const res = await fetch(`/data/scheme-${id}.json`)
        return res.ok ? ([id, (await res.json()) as SchemeBundle] as const) : null
      }),
    )
    const next = { ...bundleCache }
    for (const pair of loaded) {
      if (pair) next[pair[0]] = pair[1]
    }
    bundleCache = next
  }

  async function ensureSearchIndex() {
    if (searchIndex || loadingSearch) return
    loadingSearch = true
    try {
      const res = await fetch('/data/search-index.json')
      if (res.ok) searchIndex = (await res.json()) as SearchIndexPayload
    } finally {
      loadingSearch = false
    }
  }

  function syncUrl() {
    if (typeof window === 'undefined') return
    const url = new URL(window.location.href)
    const serializedCols = serializeColsParam(selectedCols)
    if (serializedCols === null) url.searchParams.delete('cols')
    else url.searchParams.set('cols', serializedCols)
    url.searchParams.delete('dicts')
    if (filter === 'all') url.searchParams.delete('filter')
    else url.searchParams.set('filter', filter)
    if (view === 'both') url.searchParams.delete('view')
    else url.searchParams.set('view', view)
    if (query.trim()) url.searchParams.set('q', query.trim())
    else url.searchParams.delete('q')
    try {
      replaceState(url, {})
    } catch {
      // ignore during hydration
    }
  }

  function applyCols(nextCols: string[]) {
    selectedCols = nextCols
    if (scrollerEl) scrollerEl.scrollTop = 0
    scrollTop = 0
    void ensureSchemeBundles(nextCols)
    syncUrl()
  }

  function setPreset(next: ColumnPreset) {
    lastToggledIdx = null
    applyCols(schemesForPreset(next))
  }

  function toggleAllCols() {
    lastToggledIdx = null
    if (allSelected) {
      applyCols(schemesForPreset('all'))
    } else {
      applyCols([...AVAILABLE_SCHEME_IDS])
    }
  }

  function toggleSchemeCol(index: number, checked: boolean, shiftKey: boolean) {
    const nextSet = new Set(selectedCols)
    if (shiftKey && lastToggledIdx !== null) {
      const lo = Math.min(lastToggledIdx, index)
      const hi = Math.max(lastToggledIdx, index)
      for (let i = lo; i <= hi; i++) {
        const sid = AVAILABLE_SCHEME_IDS[i]
        if (!sid) continue
        if (checked) nextSet.add(sid)
        else nextSet.delete(sid)
      }
    } else {
      const sid = AVAILABLE_SCHEME_IDS[index]
      if (sid) {
        if (checked) nextSet.add(sid)
        else nextSet.delete(sid)
      }
    }
    lastToggledIdx = index
    const ordered = AVAILABLE_SCHEME_IDS.filter((id) => nextSet.has(id))
    applyCols(ordered)
  }

  function setFilter(next: TableFilter) {
    filter = next
    if (scrollerEl) scrollerEl.scrollTop = 0
    scrollTop = 0
    syncUrl()
  }

  function setView(next: ViewMode) {
    view = next
    syncUrl()
  }

  function onQueryInput(event: Event) {
    query = (event.currentTarget as HTMLInputElement).value
    if (scrollerEl) scrollerEl.scrollTop = 0
    scrollTop = 0
    void ensureSearchIndex()
    syncUrl()
  }

  function clearAll() {
    query = ''
    filter = 'all'
    lastToggledIdx = null
    applyCols(schemesForPreset('all'))
  }

  function onScroll() {
    if (scrollerEl) scrollTop = scrollerEl.scrollTop
  }

  function headHref(head: HeadSummary): string {
    if (head.text) return href(`/char/${encodeURIComponent(head.text)}`)
    return href(`/form/${encodeURIComponent(head.form)}`)
  }

  function schemeShortHeading(id: string): { year: string; tag: string; isWithdrawn: boolean } {
    const s = SCHEME_BY_ID.get(id)
    if (!s) return { year: id, tag: '', isWithdrawn: false }
    const tag =
      s.kind === 'dictionary'
        ? t('scheme.kind.dictionary')
        : s.country !== 'cn'
          ? t(`country.${s.country}`)
          : s.kind === 'draft'
            ? t('scheme.kind.draft')
            : s.kind === 'withdrawn'
              ? t('scheme.kind.withdrawn')
              : ''
    return { year: String(s.year), tag, isWithdrawn: s.kind === 'withdrawn' }
  }

  onMount(() => {
    // Fallback for browsers without popover="hint": switch toggletips to auto on beforetoggle
    const probe = document.createElement('div')
    probe.setAttribute('popover', 'hint')
    const supportsHint = (probe as HTMLElement & { popover?: string }).popover === 'hint'
    const onBeforeToggle = (event: Event) => {
      const target = event.target as (HTMLElement & { popover?: string }) | null
      const newState = (event as Event & { newState?: string }).newState
      if (
        !supportsHint &&
        newState === 'open' &&
        target?.id === 'table-legend-tip' &&
        target.getAttribute('popover') === 'hint'
      ) {
        target.setAttribute('popover', 'auto')
      }
    }
    document.addEventListener('beforetoggle', onBeforeToggle, true)

    const ro = new ResizeObserver(() => {
      if (scrollerEl) viewportHeight = Math.max(360, scrollerEl.clientHeight)
    })
    if (scrollerEl) {
      viewportHeight = Math.max(360, scrollerEl.clientHeight)
      ro.observe(scrollerEl)
    }

    return () => {
      document.removeEventListener('beforetoggle', onBeforeToggle, true)
      ro.disconnect()
    }
  })
</script>

<Seo
  title={t('page.tableTitle')}
  image={`/og/v1/section/home.png?lang=${page.params.locale ?? 'en'}`}
/>

<div class="table-page">
  <section class="controls" aria-label={t('page.tableTitle')}>
    <div class="bar-top">
      <div class="search-wrap">
        <input
          class="ga-input search-input"
          type="search"
          value={query}
          placeholder={t('table.searchPlaceholder')}
          aria-label={t('table.searchLabel')}
          onfocus={ensureSearchIndex}
          oninput={onQueryInput}
        />
      </div>

      <div class="bar-right">
        <div class="preset-wrap">
          <button
            type="button"
            class="ga-button preset-btn"
            popovertarget="cols-preset-menu"
            popovertargetaction="toggle"
            aria-controls="cols-preset-menu"
          >
            <span class="muted small">{t('table.columns')}</span>
            <span>
              {activePreset === 'custom'
                ? t('table.columnsCustom', { n: visibleCols.length })
                : t(`table.preset.${activePreset}`)}
            </span>
            <span aria-hidden="true">▾</span>
          </button>
          <div id="cols-preset-menu" class="preset-menu" popover="auto" bind:this={colsMenuEl}>
            <div class="menu-section">
              <span class="menu-heading">{t('table.presets')}</span>
              <div class="preset-chips" role="group" aria-label={t('table.presets')}>
                {#each COLUMN_PRESETS as p (p)}
                  <button
                    type="button"
                    class="preset-chip"
                    class:is-current={activePreset === p}
                    aria-pressed={activePreset === p}
                    onclick={() => setPreset(p)}
                  >
                    {t(`table.preset.${p}`)}
                  </button>
                {/each}
              </div>
            </div>

            <div class="menu-section menu-section--list">
              <label class="col-option col-option--all">
                <input
                  type="checkbox"
                  class="col-check"
                  checked={allSelected}
                  bind:this={selectAllEl}
                  onchange={toggleAllCols}
                />
                <span class="col-option__label">{t('table.selectAll')}</span>
                <span class="col-option__count mono">
                  {selectedCols.length}/{AVAILABLE_SCHEME_IDS.length}
                </span>
              </label>

              <div class="col-list" role="group" aria-label={t('table.schemes')}>
                {#each AVAILABLE_SCHEMES as sch, idx (sch.id)}
                  {@const isChecked = selectedSet.has(sch.id)}
                  <label class="col-option" class:is-selected={isChecked}>
                    <input
                      type="checkbox"
                      class="col-check"
                      checked={isChecked}
                      onclick={(e) => {
                        const input = e.currentTarget as HTMLInputElement
                        toggleSchemeCol(idx, input.checked, e.shiftKey)
                      }}
                    />
                    <span class="col-option__year mono">{sch.year}</span>
                    <span class="col-option__title" lang={schemeLang(sch)}>{sch.title}</span>
                    {#if sch.kind === 'dictionary' || sch.kind === 'withdrawn'}
                      <span class={kindBadgeClass(sch.kind)}>{t(`scheme.kind.${sch.kind}`)}</span>
                    {:else if sch.country !== 'cn'}
                      <span class="ga-badge">{t(`country.${sch.country}`)}</span>
                    {/if}
                  </label>
                {/each}
              </div>
            </div>
          </div>
        </div>

        <div class="segmented" role="group" aria-label={t('table.view')}>
          {#each VIEW_MODES as mode (mode)}
            <button
              type="button"
              class="seg-btn"
              class:is-active={view === mode}
              aria-pressed={view === mode}
              onclick={() => setView(mode)}
            >
              {t(`table.view.${mode}`)}
            </button>
          {/each}
        </div>

        <button
          type="button"
          class="ga-button help-btn"
          popovertarget="table-legend-tip"
          popovertargetaction="show"
          aria-label={t('table.helpLabel')}
        >
          ?
        </button>
        <div id="table-legend-tip" class="legend-tip" popover="hint" role="tooltip">
          {t('table.helpBody')}
        </div>
      </div>
    </div>

    <div class="bar-filters">
      <div class="chip-row" role="group" aria-label={t('page.tableTitle')}>
        {#each TABLE_FILTERS as f (f)}
          <button
            type="button"
            class="ga-chip"
            aria-pressed={filter === f}
            onclick={() => setFilter(f)}
          >
            {t(`table.filter.${f}`)}
          </button>
        {/each}
      </div>
      <span class="row-count mono">{t('table.rowCount', { n: totalRows })}</span>
    </div>
  </section>

  {#if totalRows === 0}
    <div class="ga-empty">
      <span class="ga-empty__mark" aria-hidden="true">·</span>
      <h2 class="ga-empty__title">{t('table.emptyTitle')}</h2>
      <button type="button" class="ga-button" onclick={clearAll}>{t('table.clear')}</button>
    </div>
  {:else}
    <!-- Desktop & tablet virtualized semantic table with sticky header & sticky first column -->
    <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
    <div
      class="table-region"
      tabindex="0"
      role="region"
      aria-label={t('page.tableTitle')}
      bind:this={scrollerEl}
      onscroll={onScroll}
    >
      <table class="cmp-table">
        <thead>
          <tr>
            <th scope="col" class="col-head">{t('table.base')}</th>
            {#each visibleCols as colId (colId)}
              {@const sch = SCHEME_BY_ID.get(colId)}
              {@const hd = schemeShortHeading(colId)}
              <th scope="col" class="col-scheme" class:is-withdrawn={hd.isWithdrawn}>
                <a class="col-link" href={href(`/scheme/${colId}`)} title={sch?.title ?? colId}>
                  <span class="col-year mono">{hd.year}</span>
                  {#if hd.tag}
                    <span class="col-tag" class:is-withdrawn={hd.isWithdrawn}>{hd.tag}</span>
                  {/if}
                  {#if sch}
                    <span class="col-title" lang={schemeLang(sch)}>{sch.title}</span>
                  {/if}
                </a>
              </th>
            {/each}
          </tr>
        </thead>

        <tbody>
          {#if padTop > 0}
            <tr class="spacer" aria-hidden="true">
              <td colspan={visibleCols.length + 1} style:block-size="{padTop}px"></td>
            </tr>
          {/if}

          {#each visibleRows as head (head.id)}
            <tr class="data-row">
              <th scope="row" class="cell-head">
                <a class="head-link" href={headHref(head)} lang="zh-Hant">
                  {#if head.text}
                    <span class="head-glyph">{head.text}</span>
                  {:else if head.ids}
                    <IdsGlyph ids={head.ids} drawing={head.drawing} size={24} compact />
                  {:else}
                    <span class="mono small">{head.id}</span>
                  {/if}
                </a>
              </th>

              {#each visibleCols as colId (colId)}
                {@const sch = SCHEME_BY_ID.get(colId)}
                {@const cellLang = sch ? schemeLang(sch) : 'zh-Hans'}
                {@const cell = resolveCell(head, indexes.get(colId))}
                <td class="cell-scheme" data-scheme-label={schemeShortHeading(colId).year}>
                  {#if cell.state === 'not-listed'}
                    <span class="mark-absent" aria-label={t('table.notListed')}>·</span>
                  {:else if cell.state === 'unchanged'}
                    {@const item = cell.items[0]}
                    {#if item.sighting}
                      <a
                        class="mark-same"
                        href={href(`/scheme/${colId}/page/${item.sighting.page}?entry=${item.entry.id}`)}
                        title={t('table.unchanged')}
                        aria-label={t('table.unchanged')}
                      >
                        =
                      </a>
                    {:else}
                      <span class="mark-same" aria-label={t('table.unchanged')}>=</span>
                    {/if}
                  {:else}
                    <div class="cell-forms">
                      {#each cell.items as item (item.entry.id)}
                        {@const pageUrl = item.sighting
                          ? href(`/scheme/${colId}/page/${item.sighting.page}?entry=${item.entry.id}`)
                          : null}
                        {#if pageUrl}
                          <a
                            class="form-link"
                            class:is-conditional={Boolean(item.entry.condition)}
                            href={pageUrl}
                            title={item.entry.condition || item.entry.footnote || undefined}
                          >
                            {#if (view === 'photo' || view === 'both') && item.hasFormPhoto && item.sighting && item.page}
                              <GlyphCrop
                                imageKey={item.page.image_key}
                                pageWidth={item.page.width}
                                pageHeight={item.page.height}
                                x={item.sighting.x}
                                y={item.sighting.y}
                                w={item.sighting.w}
                                h={item.sighting.h}
                                alt={item.rendered.text || item.rendered.ids || head.text}
                                height={36}
                                rotate={editionGlyphRotation(item.sighting.edition)}
                              />
                            {:else if view === 'photo' && !item.hasFormPhoto}
                              <span class="no-scan-wrap">
                                {#if item.rendered.isEncoded}
                                  <span class="form-glyph" lang={cellLang}>{item.rendered.text}</span>
                                {:else if item.rendered.ids}
                                  <IdsGlyph ids={item.rendered.ids} drawing={item.rendered.drawing} size={22} compact />
                                {/if}
                                <span class="no-scan-tag">{t('table.noScan')}</span>
                              </span>
                            {/if}

                            {#if view === 'type' || view === 'both'}
                              {#if item.rendered.isEncoded}
                                <span class="form-glyph" lang={cellLang}>{item.rendered.text}</span>
                              {:else if item.rendered.ids}
                                <IdsGlyph ids={item.rendered.ids} drawing={item.rendered.drawing} size={22} compact />
                              {:else if view === 'type'}
                                <span class="no-scan-tag">{t('book.unencoded')}</span>
                              {/if}
                            {/if}

                            {#if item.entry.footnote || item.entry.condition}
                              <span class="fn-dot" aria-hidden="true">•</span>
                            {/if}
                          </a>
                        {:else}
                          <span
                            class="form-link is-static"
                            class:is-conditional={Boolean(item.entry.condition)}
                            title={item.entry.condition || item.entry.footnote || undefined}
                          >
                            {#if item.rendered.isEncoded}
                              <span class="form-glyph" lang={cellLang}>{item.rendered.text}</span>
                            {:else if item.rendered.ids}
                              <IdsGlyph ids={item.rendered.ids} drawing={item.rendered.drawing} size={22} compact />
                            {/if}
                            {#if view === 'photo'}
                              <span class="no-scan-tag">{t('table.noScan')}</span>
                            {/if}
                            {#if item.entry.footnote || item.entry.condition}
                              <span class="fn-dot" aria-hidden="true">•</span>
                            {/if}
                          </span>
                        {/if}
                      {/each}
                    </div>
                  {/if}
                </td>
              {/each}
            </tr>
          {/each}

          {#if padBottom > 0}
            <tr class="spacer" aria-hidden="true">
              <td colspan={visibleCols.length + 1} style:block-size="{padBottom}px"></td>
            </tr>
          {/if}
        </tbody>
      </table>
    </div>
  {/if}
</div>

<style>
  .table-page {
    inline-size: 100%;
    max-inline-size: 1440px;
    margin-inline: auto;
    padding: 18px var(--page-gutter) 48px;
    display: grid;
    gap: 14px;
  }

  .controls {
    display: grid;
    gap: 10px;
  }

  .bar-top {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 10px 12px;
  }

  .search-wrap {
    flex: 1 1 260px;
    min-inline-size: 200px;
  }

  .search-input {
    inline-size: 100%;
  }

  .bar-right {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px;
  }

  .preset-wrap {
    position: relative;
  }

  .preset-btn {
    anchor-name: --cols-preset-btn;
    display: inline-flex;
    align-items: center;
    gap: 8px;
    min-block-size: 40px;
    padding-inline: 12px;
    font-size: 13px;
  }

  .preset-menu {
    inline-size: min(360px, calc(100dvw - 2rem));
    max-block-size: min(72dvh, 540px);
    overflow: auto;
    padding: 8px;
    border: 1px solid var(--line);
    border-radius: var(--ga-radius-md);
    background: var(--surface);
    color: var(--ink);
    box-shadow: 0 10px 26px var(--shadow-menu);
  }

  @supports (position-area: block-end) {
    .preset-menu {
      inset: auto;
      margin: 0;
      margin-block-start: 4px;
      position-anchor: --cols-preset-btn;
      position-area: block-end span-inline-start;
      position-try-fallbacks: flip-block, flip-inline;
    }
  }

  .menu-section {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: 6px;
    padding-block: 4px;
  }

  .menu-section--list {
    margin-block-start: 6px;
    padding-block-start: 8px;
    border-block-start: 1px solid var(--line);
    gap: 2px;
  }

  .menu-heading {
    padding-inline: 4px;
    color: var(--muted);
    font-size: 12px;
    font-weight: 550;
  }

  .preset-chips {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
  }

  .preset-chip {
    min-block-size: 32px;
    padding: 4px 10px;
    border: 1px solid var(--line);
    border-radius: var(--ga-radius-sm);
    background: var(--surface);
    color: var(--ink);
    font-size: 12px;
    cursor: pointer;
  }

  .preset-chip:hover {
    border-color: var(--line-strong);
  }

  .preset-chip.is-current {
    border-color: var(--accent);
    background: var(--accent-light);
    color: var(--accent);
    font-weight: 600;
  }

  .col-list {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: 2px;
  }

  .col-option {
    display: flex;
    align-items: center;
    gap: 8px;
    min-inline-size: 0;
    inline-size: 100%;
    min-block-size: 44px;
    padding: 4px 8px;
    border-radius: var(--ga-radius-xs);
    cursor: pointer;
    user-select: none;
  }

  .col-option:hover {
    background: var(--surface-sunken);
  }

  .col-option--all {
    font-weight: 550;
    border-block-end: 1px solid var(--line);
    border-radius: 0;
    margin-block-end: 2px;
  }

  .col-option__label {
    font-size: 13px;
  }

  .col-option__count {
    margin-inline-start: auto;
    color: var(--muted);
    font-size: 12px;
    font-variant-numeric: tabular-nums;
  }

  .col-option__year {
    flex: none;
    color: var(--muted);
    font-size: 12px;
    font-variant-numeric: tabular-nums;
  }

  .col-option__title {
    min-inline-size: 0;
    flex: 1 1 auto;
    font-size: 13px;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .col-check {
    --checkbox-size: 18px;
    --checkbox-icon-size: 12px;
    --icon-check: url("data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='black' stroke-width='3.5' stroke-linecap='round' stroke-linejoin='round'><polyline points='20 6 9 17 4 12'></polyline></svg>");
    --icon-dash: url("data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='black' stroke-width='4.5' stroke-linecap='round' stroke-linejoin='round'><line x1='5' y1='12' x2='19' y2='12'></line></svg>");

    appearance: none;
    flex: none;
    display: inline-grid;
    place-content: center;
    inline-size: var(--checkbox-size);
    block-size: var(--checkbox-size);
    margin: 0;
    border: 1.5px solid var(--line-strong);
    border-radius: 4px;
    background: var(--surface);
    cursor: pointer;
  }

  .col-check::before {
    content: '';
    inline-size: var(--checkbox-icon-size);
    block-size: var(--checkbox-icon-size);
    background-color: var(--on-color);
    mask: var(--checkbox-icon) no-repeat center / contain;
    scale: 0;
  }

  @media (prefers-reduced-motion: no-preference) {
    .col-check::before {
      transition: scale 120ms ease;
    }
  }

  .col-check:checked {
    --checkbox-icon: var(--icon-check);
    border-color: var(--accent-solid);
    background: var(--accent-solid);
  }

  .col-check:indeterminate {
    --checkbox-icon: var(--icon-dash);
    border-color: var(--accent-solid);
    background: var(--accent-solid);
  }

  .col-check:is(:checked, :indeterminate)::before {
    scale: 1;
  }

  .col-check:focus-visible {
    outline: 3px solid var(--focus-ring);
    outline-offset: 2px;
  }

  @media (forced-colors: active) {
    .col-check::before {
      background-color: CanvasText;
    }
  }

  .segmented {
    display: inline-flex;
    padding: 2px;
    border: 1px solid var(--line);
    border-radius: var(--ga-radius-sm);
    background: var(--surface-sunken);
  }

  .seg-btn {
    min-block-size: 34px;
    padding: 4px 11px;
    border: 0;
    border-radius: calc(var(--ga-radius-sm) - 2px);
    background: transparent;
    color: var(--muted);
    font-size: 13px;
    font-weight: 500;
    cursor: pointer;
  }

  .seg-btn:hover {
    color: var(--ink);
  }

  .seg-btn.is-active {
    background: var(--surface);
    color: var(--ink);
    box-shadow: 0 1px 3px light-dark(rgb(0 0 0 / 10%), rgb(0 0 0 / 35%));
  }

  .help-btn {
    anchor-name: --table-legend-btn;
    inline-size: 36px;
    min-inline-size: 36px;
    min-block-size: 36px;
    padding: 0;
    font-weight: 600;
  }

  .legend-tip {
    max-inline-size: 34ch;
    padding: 10px 12px;
    border: 1px solid var(--line);
    border-radius: var(--ga-radius-md);
    background: var(--surface);
    color: var(--ink);
    font-size: 13px;
    line-height: 1.45;
    box-shadow: 0 10px 26px var(--shadow-menu);
  }

  @supports (position-area: block-end) {
    .legend-tip {
      inset: auto;
      margin: 0;
      margin-block-start: 6px;
      position-anchor: --table-legend-btn;
      position-area: block-end span-inline-start;
      position-try-fallbacks: flip-block, flip-inline;
    }
  }

  .bar-filters {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 8px 16px;
  }

  .chip-row {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
  }

  .row-count {
    color: var(--muted);
    font-size: 13px;
    font-variant-numeric: tabular-nums;
  }

  .table-region {
    overflow: auto;
    max-block-size: min(74vh, 780px);
    border: 1px solid var(--line);
    border-radius: var(--ga-radius-md);
    background: var(--surface);
    scrollbar-width: thin;
  }

  .table-region:focus-visible {
    outline: 3px solid var(--focus-ring);
    outline-offset: 2px;
  }

  .cmp-table {
    inline-size: 100%;
    border-collapse: separate;
    border-spacing: 0;
    table-layout: fixed;
  }

  .cmp-table thead th {
    position: sticky;
    inset-block-start: 0;
    z-index: 3;
    background: var(--surface-sunken);
    border-block-end: 1px solid var(--line);
    padding: 10px 12px;
    text-align: start;
    vertical-align: top;
  }

  .cmp-table thead th.col-head {
    inset-inline-start: 0;
    z-index: 4;
    inline-size: 84px;
    border-inline-end: 1px solid var(--line);
    color: var(--muted);
    font-size: 12px;
    font-weight: 600;
  }

  .col-scheme {
    min-inline-size: 150px;
  }

  .col-link {
    display: grid;
    gap: 2px;
    color: var(--ink);
  }

  .col-link:hover .col-year {
    color: var(--accent);
  }

  .col-year {
    font-size: 15px;
    font-weight: 650;
    line-height: 1.2;
  }

  .col-tag {
    display: inline-block;
    justify-self: start;
    padding: 1px 6px;
    border-radius: 999px;
    font-size: 12px;
    background: var(--surface);
    color: var(--muted);
    border: 1px solid var(--line);
  }

  .col-tag.is-withdrawn {
    color: var(--wrong);
    border-color: color-mix(in srgb, var(--wrong) 35%, var(--line));
  }

  .col-title {
    color: var(--muted);
    font-size: 12px;
    font-weight: 400;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .spacer td {
    padding: 0;
    border: 0;
  }

  .data-row {
    block-size: 60px;
  }

  .data-row:hover .cell-head,
  .data-row:hover .cell-scheme {
    background: var(--accent-light);
  }

  .cell-head {
    position: sticky;
    inset-inline-start: 0;
    z-index: 2;
    background: var(--surface);
    border-inline-end: 1px solid var(--line);
    border-block-end: 1px solid var(--line);
    padding: 6px 10px;
    text-align: center;
    vertical-align: middle;
  }

  .head-link {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    min-inline-size: 40px;
    min-block-size: 40px;
    border-radius: var(--ga-radius-xs);
    color: var(--ink);
  }

  .head-link:hover {
    color: var(--accent);
    background: var(--surface-sunken);
  }

  .head-glyph {
    font-size: 24px;
    line-height: 1.1;
    font-weight: 500;
  }

  .cell-scheme {
    border-block-end: 1px solid var(--line);
    padding: 6px 12px;
    vertical-align: middle;
  }

  .mark-absent {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    min-inline-size: 28px;
    color: var(--muted);
    font-size: 18px;
    opacity: 0.55;
  }

  .mark-same {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    min-inline-size: 28px;
    min-block-size: 28px;
    padding-inline: 6px;
    border: 1px solid var(--line);
    border-radius: 6px;
    background: var(--surface-sunken);
    color: var(--muted);
    font-family: var(--ga-font-mono);
    font-size: 14px;
    font-weight: 600;
  }

  a.mark-same:hover {
    border-color: var(--accent);
    color: var(--accent);
  }

  .cell-forms {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 6px 10px;
  }

  .form-link {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    padding: 2px 4px;
    border-radius: 5px;
    color: var(--ink);
  }

  .form-link.is-conditional {
    border-bottom: 1.5px dashed var(--line-strong);
    border-radius: 5px 5px 0 0;
  }

  a.form-link:hover {
    background: var(--surface-sunken);
    color: var(--accent);
  }

  .form-glyph {
    font-size: 22px;
    line-height: 1.1;
  }

  .ids-glyph {
    font-size: 14px;
    color: var(--ink);
  }

  .no-scan-wrap {
    display: inline-flex;
    align-items: center;
    gap: 4px;
  }

  .no-scan-tag {
    padding: 1px 6px;
    border: 1px dashed var(--line-strong);
    border-radius: 999px;
    color: var(--muted);
    font-size: 12px;
  }

  .fn-dot {
    color: var(--accent);
    font-size: 12px;
    line-height: 1;
  }

  /* Below 640px: each row becomes a card with base at left, scrolling strip of schemes at right */
  @media (max-width: 640px) {
    .table-region {
      max-block-size: 72dvh;
    }

    .cmp-table,
    .cmp-table tbody {
      display: block;
    }

    .cmp-table thead {
      display: none;
    }

    .cmp-table tr.spacer {
      display: block;
    }

    .cmp-table tr.spacer td {
      display: block;
    }

    .cmp-table tr.data-row {
      display: flex;
      align-items: center;
      block-size: 60px;
      border-block-end: 1px solid var(--line);
      overflow-x: auto;
      scrollbar-width: thin;
    }

    .cell-head {
      flex: none;
      inline-size: 64px;
      border-block-end: 0;
    }

    .cell-scheme {
      display: flex;
      flex: none;
      align-items: center;
      gap: 6px;
      border-block-end: 0;
      padding: 6px 10px;
    }

    .cell-scheme::before {
      content: attr(data-scheme-label);
      color: var(--muted);
      font-family: var(--ga-font-mono);
      font-size: 12px;
    }
  }
</style>
