<script lang="ts">
  import { pageImageUrl } from '$lib/media'

  let {
    imageKey,
    pageWidth,
    pageHeight,
    x,
    y,
    w,
    h,
    alt,
    height = 38,
  }: {
    imageKey: string
    pageWidth: number
    pageHeight: number
    x: number
    y: number
    w: number
    h: number
    alt: string
    height?: number
  } = $props()

  const aspect = $derived(
    pageWidth > 0 && pageHeight > 0 && w > 0 && h > 0
      ? (w * pageWidth) / (h * pageHeight)
      : 1,
  )
  const boxWidth = $derived(Math.round(Math.max(22, Math.min(84, height * aspect))))
  const src = $derived(pageImageUrl(imageKey, 1600))
</script>

<span
  class="crop"
  style:inline-size="{boxWidth}px"
  style:block-size="{height}px"
>
  <img
    {src}
    {alt}
    loading="lazy"
    decoding="async"
    draggable="false"
    style:inline-size="{100 / Math.max(w, 0.001)}%"
    style:block-size="{100 / Math.max(h, 0.001)}%"
    style:inset-inline-start="{(-x / Math.max(w, 0.001)) * 100}%"
    style:inset-block-start="{(-y / Math.max(h, 0.001)) * 100}%"
  />
</span>

<style>
  .crop {
    position: relative;
    display: inline-block;
    flex: none;
    overflow: hidden;
    border: 1px solid var(--line);
    border-radius: 4px;
    background: var(--scan-paper);
    vertical-align: middle;
  }

  .crop img {
    position: absolute;
    max-inline-size: none;
    max-block-size: none;
    display: block;
    pointer-events: none;
    user-select: none;
  }
</style>
