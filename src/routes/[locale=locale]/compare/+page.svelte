<script lang="ts">
  import CompareView from '$lib/components/CompareView.svelte'
  import { t } from '$lib/t'

  let { data } = $props()
</script>

<svelte:head>
  <title>{t('page.graphTitle')} · {t('app.name')}</title>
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
