<script lang="ts">
  import { page } from '$app/state'
  import CompareView from '$lib/components/CompareView.svelte'
  import Seo from '$lib/components/Seo.svelte'
  import { t } from '$lib/t'

  let { data } = $props()
</script>

<Seo
  title={t('page.graphTitle')}
  image={`/og/v1/section/compare.png?lang=${page.params.locale ?? 'en'}`}
/>

<CompareView
  leftId={data.leftId}
  rightId={data.rightId}
  heads={data.heads}
  leftBundle={data.leftBundle}
  rightBundle={data.rightBundle}
  initialFilter={data.filter}
  initialView={data.view}
  initialQuery={data.q}
/>
