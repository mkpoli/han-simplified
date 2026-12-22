<script lang="ts">
  import { composedGlyphOf } from '$lib/data/composed'

  let {
    ids,
    size = 24,
    showSequence = true,
    compact = false,
  }: {
    ids: string
    size?: number
    showSequence?: boolean
    compact?: boolean
  } = $props()

  const drawing = $derived(composedGlyphOf(ids))
</script>

<span
  class="ids-item"
  class:is-compact={compact}
  title={`IDS: ${ids}`}
  aria-label={`IDS ${ids}`}
>
  {#if drawing}
    <span
      class="ids-plate"
      style:width={`${size}px`}
      style:height={`${size}px`}
      aria-hidden="true"
    >
      <svg viewBox={drawing.vb} class="ids-svg">
        <path d={drawing.d} />
      </svg>
    </span>
  {/if}
  {#if showSequence || !drawing}
    <span class="ids-meta">
      <span class="ids-tag" aria-hidden="true">IDS</span>
      <span class="ids-seq" lang="zh">{ids}</span>
    </span>
  {/if}
</span>

<style>
  .ids-item {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    vertical-align: middle;
    max-width: 100%;
  }

  .ids-item.is-compact {
    gap: 4px;
  }

  .ids-plate {
    display: inline-grid;
    place-items: center;
    flex: none;
    padding: 2px;
    border-radius: 5px;
    border: 1px dashed color-mix(in srgb, var(--tag-form-ink, var(--accent)) 55%, var(--line-strong));
    background: color-mix(in srgb, var(--tag-form-ink, var(--accent)) 7%, var(--surface));
    color: var(--ink);
  }

  .ids-svg {
    display: block;
    width: 100%;
    height: 100%;
  }

  .ids-svg path {
    fill: currentColor;
  }

  .ids-meta {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    min-width: 0;
  }

  .ids-tag {
    display: inline-block;
    padding: 0 4px;
    border-radius: 3px;
    font-family: var(--font-mono);
    font-size: 9.5px;
    font-weight: 600;
    line-height: 15px;
    letter-spacing: 0.03em;
    color: var(--tag-form-ink, var(--accent));
    background: color-mix(in srgb, var(--tag-form-ink, var(--accent)) 12%, transparent);
    border: 1px solid color-mix(in srgb, var(--tag-form-ink, var(--accent)) 28%, transparent);
    flex: none;
  }

  .ids-seq {
    font-family: var(--font-mono);
    font-size: 12.5px;
    line-height: 1.25;
    color: var(--muted);
    white-space: nowrap;
  }

  .is-compact .ids-tag {
    font-size: 8.5px;
    line-height: 13px;
    padding: 0 3px;
  }

  .is-compact .ids-seq {
    font-size: 11px;
  }

  @media (forced-colors: active) {
    .ids-svg path {
      fill: CanvasText;
    }
  }
</style>
