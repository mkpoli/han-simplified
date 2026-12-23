<script lang="ts">
  import { page } from '$app/state'
  import CompareView from '$lib/components/CompareView.svelte'
  import Seo from '$lib/components/Seo.svelte'
  import { SCHEME_BY_ID } from '$lib/data/schemes'
  import { t } from '$lib/t'

  let { data } = $props()
  const left = $derived(SCHEME_BY_ID.get(data.leftId))
  const right = $derived(SCHEME_BY_ID.get(data.rightId))
</script>

<Seo
  title={`${left?.year ?? data.leftId} vs ${right?.year ?? data.rightId} · ${t('page.graphTitle')}`}
  image={`/og/v1/compare/${encodeURIComponent(data.leftId)}/${encodeURIComponent(data.rightId)}.png?lang=${page.params.locale ?? 'en'}`}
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
