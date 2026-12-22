<script lang="ts">
  import CompareView from '$lib/components/CompareView.svelte'
  import { SCHEME_BY_ID } from '$lib/data/schemes'
  import { t } from '$lib/t'

  let { data } = $props()
  const left = $derived(SCHEME_BY_ID.get(data.leftId))
  const right = $derived(SCHEME_BY_ID.get(data.rightId))
</script>

<svelte:head>
  <title>{left?.year ?? data.leftId} vs {right?.year ?? data.rightId} · {t('page.graphTitle')} · {t('app.name')}</title>
  <meta name="description" content={t('app.description')} />
</svelte:head>

<CompareView
  leftId={data.leftId}
  rightId={data.rightId}
  heads={data.heads}
  leftBundle={data.leftBundle}
  rightBundle={data.rightBundle}
  initialFilter={data.filter}
  initialView={data.view}
  initialQuery={data.q}
  initialIncludeDictionaries={data.includeDictionaries}
/>
