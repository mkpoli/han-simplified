<script lang="ts">
  import { page } from '$app/state'
  import { isLocale, LOCALES, translate, type Locale } from '$lib/i18n'

  interface Props {
    title?: string
    description?: string
    image?: string | null
    type?: string
    index?: boolean
  }

  let { title = '', description = '', image = null, type = 'website', index = true }: Props = $props()

  const OG_LOCALE: Record<Locale, string> = {
    en: 'en_US',
    ja: 'ja_JP',
    'zh-Hant': 'zh_TW',
    'zh-Hans': 'zh_CN',
    ko: 'ko_KR',
    vi: 'vi_VN',
  }

  const activeLocale = $derived<Locale>(isLocale(page.params.locale) ? page.params.locale : 'en')
  const site = $derived(translate(activeLocale, 'app.name'))
  const fullTitle = $derived(title ? `${title} · ${site}` : site)
  const desc = $derived(description || translate(activeLocale, 'app.description'))
  const subpath = $derived(page.url.pathname.replace(/^\/[^/]+/, '') || '')
  const canonical = $derived(`${page.url.origin}/${activeLocale}${subpath}`)
  const alternates = $derived(
    LOCALES.map((loc) => ({ tag: loc, href: `${page.url.origin}/${loc}${subpath}` })),
  )
  const ogLocale = $derived(OG_LOCALE[activeLocale])
  const ogAlternates = $derived(
    LOCALES.filter((loc) => loc !== activeLocale).map((loc) => OG_LOCALE[loc]),
  )
  const fallbackImage = $derived(`/og/v1/section/home.png?lang=${activeLocale}`)
  const picture = $derived(new URL(image || fallbackImage, page.url.origin).href)
  const imageAlt = $derived(title ? `${title} · ${site}` : site)
</script>

<svelte:head>
  <title>{fullTitle}</title>
  <meta name="description" content={desc} />
  {#if index}
    <link rel="canonical" href={canonical} />
    {#each alternates as alt (alt.tag)}
      <link rel="alternate" hreflang={alt.tag} href={alt.href} />
    {/each}
    <link rel="alternate" hreflang="x-default" href={`${page.url.origin}/en${subpath}`} />
  {:else}
    <meta name="robots" content="noindex, follow" />
  {/if}
  <meta property="og:site_name" content={site} />
  <meta property="og:title" content={title || site} />
  <meta property="og:description" content={desc} />
  <meta property="og:type" content={type} />
  <meta property="og:url" content={canonical} />
  <meta property="og:locale" content={ogLocale} />
  {#each ogAlternates as altLocale (altLocale)}
    <meta property="og:locale:alternate" content={altLocale} />
  {/each}
  <meta property="og:image" content={picture} />
  <meta property="og:image:type" content="image/png" />
  <meta property="og:image:width" content="1200" />
  <meta property="og:image:height" content="630" />
  <meta property="og:image:alt" content={imageAlt} />
  <meta name="twitter:card" content="summary_large_image" />
  <meta name="twitter:title" content={title || site} />
  <meta name="twitter:description" content={desc} />
  <meta name="twitter:image" content={picture} />
  <meta name="twitter:image:alt" content={imageAlt} />
</svelte:head>
