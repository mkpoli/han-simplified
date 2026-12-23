<script lang="ts">
  import Mark from '$lib/components/Mark.svelte'
  import { translate, type Locale } from '$lib/i18n'

  let { locale, homeHref }: { locale: Locale; homeHref: string } = $props()

  const t = (key: string) => translate(locale, key)
  const atlasHref = $derived(`https://glyphatlas.org/${locale}`)
  const rareHref = $derived(`https://rare.glyphatlas.org/${locale}`)
  const failsHref = $derived(`https://writing-fails.mkpo.li/${locale === 'en' ? '' : `${locale}/`}`)
  const moreHref = $derived(`https://moji.mkpo.li/${locale === 'en' ? '' : `${locale}/`}`)

  const sites = $derived([
    { name: 'Glyph Atlas', href: atlasHref, logo: '/sites/glyph-atlas.svg' },
    { name: 'Rare Character Compendium', href: rareHref, logo: '/sites/rare-compendium.svg' },
    { name: 'Writing Fails', href: failsHref, logo: '/sites/writing-fails.svg' },
    { name: 'Tangut Input', href: 'https://tangut.mkpo.li/', logo: '/sites/tangut-input.svg' },
    { name: 'Jurchen Input', href: 'https://jurchen.mkpo.li/', logo: '/sites/jurchen-input.svg' },
    { name: 'Han Input', href: 'https://han.mkpo.li/', logo: '/sites/han-input.svg' },
    { name: 'IDS Workshop', href: 'https://ids.mkpo.li/', logo: '/sites/ids-workshop.svg' },
  ])

  let open = $state(false)
  let root = $state<HTMLDivElement>()
  let trigger = $state<HTMLButtonElement>()

  const items = () => [...(root?.querySelectorAll<HTMLElement>('[role="menuitem"]') ?? [])]

  function show() {
    open = true
    requestAnimationFrame(() => root?.querySelector<HTMLElement>('[aria-current]')?.focus())
  }

  function hide(refocus = false) {
    open = false
    if (refocus) trigger?.focus()
  }

  function onTriggerKey(event: KeyboardEvent) {
    if (!['ArrowDown', 'ArrowUp', 'Enter', ' '].includes(event.key)) return
    event.stopPropagation()
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault()
      show()
    }
  }

  function onMenuKey(event: KeyboardEvent) {
    event.stopPropagation()
    const list = items()
    const at = list.indexOf(document.activeElement as HTMLElement)
    if (event.key === 'Escape') {
      event.preventDefault()
      hide(true)
    } else if (event.key === 'Tab') {
      hide()
    } else if (event.key === ' ') {
      event.preventDefault()
      list[at]?.click()
    } else {
      const to = { ArrowDown: at + 1, ArrowUp: at - 1, Home: 0, End: list.length - 1 }[event.key]
      if (to === undefined || !list.length) return
      event.preventDefault()
      list[(to + list.length) % list.length].focus()
    }
  }

  $effect(() => {
    if (!open) return
    const away = (event: PointerEvent) => {
      if (root && !event.composedPath().includes(root)) hide()
    }
    document.addEventListener('pointerdown', away, true)
    return () => document.removeEventListener('pointerdown', away, true)
  })
</script>

<div class="site-select" bind:this={root}>
  <button
    bind:this={trigger}
    type="button"
    class="wordmark"
    aria-haspopup="menu"
    aria-expanded={open}
    aria-label={`${t('app.name')}: ${t('nav.sites')}`}
    onclick={() => (open ? hide() : show())}
    onkeydown={onTriggerKey}
  >
    <Mark size={26} />
    <span class="name">{t('app.name')}</span>
    <small class="by" lang="en">GLYPH <b>ATLAS</b></small>
    <svg class="site-chevron" class:up={open} viewBox="0 0 10 10" width="10" height="10" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <path d="M1.5 3.5 5 7l3.5-3.5" />
    </svg>
  </button>

  {#if open}
    <div class="site-menu-panel" role="menu" tabindex="-1" aria-label={t('nav.sites')} onkeydown={onMenuKey}>
      <a role="menuitem" tabindex="-1" href={homeHref} aria-current="true" onclick={() => hide()}>
        <Mark size={26} />
        <span>{t('app.name')}</span>
        <svg class="site-tick" viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <path d="M3 8.5 6.5 12 13 4.5" />
        </svg>
      </a>
      {#each sites as site (site.href)}
        <a role="menuitem" tabindex="-1" href={site.href} onclick={() => hide()}>
          <img src={site.logo} alt="" width="26" height="26" />
          <span>{site.name}</span>
        </a>
      {/each}
      <a class="site-more" role="menuitem" tabindex="-1" href={moreHref} onclick={() => hide()}>
        <span>{t('nav.sitesMore')}</span>
        <span class="site-out" aria-hidden="true">↗</span>
      </a>
    </div>
  {/if}
</div>

<style>
  .site-select {
    position: relative;
    flex-shrink: 0;
  }

  .wordmark {
    display: inline-flex;
    align-items: center;
    gap: 10px;
    padding: 4px 6px 4px 2px;
    border: 0;
    border-radius: 8px;
    background: transparent;
    color: var(--ink);
    font: inherit;
    cursor: pointer;
    white-space: nowrap;
  }

  .wordmark:hover {
    background: var(--surface-hover, rgba(0, 0, 0, 0.04));
  }

  .wordmark:focus-visible {
    outline: 2px solid var(--focus, currentColor);
    outline-offset: 2px;
  }

  .name {
    font-weight: 600;
    letter-spacing: 0.02em;
  }

  .by {
    padding-inline-start: 10px;
    border-inline-start: 1px solid var(--line);
    color: var(--ink-muted);
    font-size: 0.72rem;
    letter-spacing: 0.12em;
  }

  .site-chevron {
    color: var(--ink-muted);
    transition: transform 0.15s ease;
  }

  .site-chevron.up {
    transform: rotate(180deg);
  }

  .site-menu-panel {
    position: absolute;
    inset-block-start: calc(100% + 6px);
    inset-inline-start: 0;
    z-index: 40;
    min-inline-size: 256px;
    padding: 6px;
    border: 1px solid var(--line);
    border-radius: 10px;
    background: var(--paper);
    box-shadow: 0 10px 28px rgba(0, 0, 0, 0.14);
    display: flex;
    flex-direction: column;
    gap: 2px;
  }

  .site-menu-panel a {
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 7px 10px;
    border-radius: 6px;
    color: var(--ink);
    text-decoration: none;
    font-size: 0.92rem;
  }

  .site-menu-panel a:hover,
  .site-menu-panel a:focus-visible {
    background: var(--surface-hover, rgba(0, 0, 0, 0.05));
    outline: none;
  }

  .site-menu-panel a span {
    flex: 1;
  }

  .site-menu-panel img {
    flex: none;
    border-radius: 5px;
  }

  .site-tick {
    flex: none;
    color: var(--accent, currentColor);
  }

  .site-more {
    margin-block-start: 4px;
    padding-block-start: 9px;
    border-block-start: 1px solid var(--line);
    color: var(--ink-muted);
  }

  .site-out {
    flex: none !important;
    color: var(--ink-muted);
  }

  @media (max-width: 640px) {
    .by {
      display: none;
    }
  }

  /* The header measures its full width before choosing a layout, so the name shrinks only once it is compact. */
  @media (max-width: 480px) {
    :global(.site-header:not(.is-wide):not(.is-measuring)) .site-select {
      flex-shrink: 1;
      min-inline-size: 0;
    }
    :global(.site-header:not(.is-wide):not(.is-measuring)) .wordmark {
      max-inline-size: 100%;
    }
    .wordmark > :global(svg) {
      flex-shrink: 0;
    }
    .name {
      overflow: hidden;
      font-size: 15px;
      text-overflow: ellipsis;
    }
  }
</style>
