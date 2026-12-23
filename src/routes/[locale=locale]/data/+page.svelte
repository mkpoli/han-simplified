<script lang="ts">
  import { page } from '$app/state'
  import Seo from '$lib/components/Seo.svelte'
  import { t } from '$lib/t'
</script>

<Seo
  title={t('page.dataTitle')}
  image={`/og/v1/section/data.png?lang=${page.params.locale ?? 'en'}`}
/>

<div class="page stack">
  <h1>{t('page.dataTitle')}</h1>
  <p class="muted">{t('page.pending')}</p>
</div>
