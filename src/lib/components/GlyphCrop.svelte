<script lang="ts">
  import { computeGlyphCropLayout, type GlyphRotation } from '$lib/crop'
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
    rotate = 0,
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
    rotate?: GlyphRotation
  } = $props()

  const layout = $derived(
    computeGlyphCropLayout({
      pageWidth,
      pageHeight,
      x,
      y,
      w,
      h,
      height,
      rotate,
    }),
  )
  const src = $derived(pageImageUrl(imageKey, 1600))
</script>

<span
  class="crop"
  style:inline-size="{layout.boxWidth}px"
  style:block-size="{layout.boxHeight}px"
>
  <span
    class="stage"
    style:inline-size="{layout.stageWidth}px"
    style:block-size="{layout.stageHeight}px"
    style:transform={layout.rotate !== 0 ? `translate(-50%, -50%) rotate(${layout.rotate}deg)` : undefined}
  >
    <img
      {src}
      {alt}
      loading="lazy"
      decoding="async"
      draggable="false"
      style:inline-size="{layout.imgWidth}px"
      style:block-size="{layout.imgHeight}px"
      style:inset-inline-start="{layout.imgLeft}px"
      style:inset-block-start="{layout.imgTop}px"
    />
  </span>
</span>

<style>
  .crop {
    position: relative;
    display: inline-block;
    flex: none;
    box-sizing: content-box;
    overflow: hidden;
    border: 1px solid var(--line);
    border-radius: 4px;
    background: var(--scan-paper);
    vertical-align: middle;
  }

  .stage {
    position: absolute;
    inset-inline-start: 50%;
    inset-block-start: 50%;
    transform: translate(-50%, -50%);
    transform-origin: center;
  }

  .stage img {
    position: absolute;
    max-inline-size: none;
    max-block-size: none;
    display: block;
    pointer-events: none;
    user-select: none;
  }
</style>
