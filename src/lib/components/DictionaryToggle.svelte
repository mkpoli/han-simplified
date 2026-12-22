<script lang="ts">
  import { onMount } from 'svelte'
  import { t } from '$lib/t'

  interface Props {
    checked: boolean
    count?: number
    onchange: (checked: boolean) => void
  }

  let { checked, count = 0, onchange }: Props = $props()

  const switchAttr = { switch: '' } as Record<string, string>

  onMount(() => {
    if (!('switch' in HTMLInputElement.prototype)) {
      void import('input-switch-polyfill/input-switch-polyfill.css')
      void import('input-switch-polyfill')
    }
  })

  function handleChange(event: Event) {
    const input = event.currentTarget as HTMLInputElement
    onchange(input.checked)
  }
</script>

<label class="dict-toggle" class:is-checked={checked}>
  <input
    class="dict-switch"
    type="checkbox"
    {...switchAttr}
    {checked}
    onchange={handleChange}
  />
  <span class="dict-label">{t('scheme.showDictionaries')}</span>
  {#if count > 0}
    <span class="dict-count mono">{count}</span>
  {/if}
</label>

<style>
  .dict-toggle {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    min-block-size: var(--ga-control-height);
    padding-inline: 12px;
    border: 1px solid var(--line);
    border-radius: var(--ga-radius-md);
    background: var(--surface);
    color: var(--ink);
    font-size: 13px;
    line-height: 1.2;
    white-space: nowrap;
    cursor: pointer;
    user-select: none;
  }

  .dict-toggle:hover {
    border-color: var(--line-strong);
  }

  .dict-toggle.is-checked {
    border-color: var(--accent);
    background: var(--accent-light);
  }

  .dict-switch {
    accent-color: var(--accent-solid);
    margin: 0;
    flex: none;
    font-size: 16px;
    cursor: pointer;
  }

  .dict-switch:global(.switch) {
    top: 0;
    --switch-background: var(--line-strong);
    --switch-thumb: var(--on-color);
  }

  .dict-switch:focus-visible {
    outline: 3px solid var(--focus-ring);
    outline-offset: 3px;
  }

  .dict-count {
    color: var(--muted);
    font-size: 12px;
    font-variant-numeric: tabular-nums;
  }

  .dict-toggle.is-checked .dict-count {
    color: var(--accent);
  }
</style>
