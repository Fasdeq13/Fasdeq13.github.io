<script setup lang="ts" generic="T extends { id: string }">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'

const props = withDefaults(defineProps<{
  items: T[]
  itemHeight: number
  height?: number
  overscan?: number
}>(), {
  height: 520,
  overscan: 6
})

const scrollerRef = ref<HTMLElement | null>(null)
const scrollTop = ref(0)
const viewportHeight = ref(props.height)

const onScroll = () => {
  if (scrollerRef.value) {
    scrollTop.value = scrollerRef.value.scrollTop
  }
}

let ro: ResizeObserver | null = null

onMounted(() => {
  if (scrollerRef.value) {
    viewportHeight.value = scrollerRef.value.clientHeight || props.height
    ro = new ResizeObserver((entries) => {
      const h = entries[0]?.contentRect.height
      if (h && h > 0) viewportHeight.value = h
    })
    ro.observe(scrollerRef.value)
  }
})

onBeforeUnmount(() => {
  ro?.disconnect()
})

watch(() => props.items.length, () => {
  if (scrollerRef.value && scrollTop.value > props.items.length * props.itemHeight) {
    scrollerRef.value.scrollTop = 0
    scrollTop.value = 0
  }
})

const totalHeight = computed(() => props.items.length * props.itemHeight)

const startIdx = computed(() => Math.max(0, Math.floor(scrollTop.value / props.itemHeight) - props.overscan))
const endIdx = computed(() => Math.min(props.items.length, Math.ceil((scrollTop.value + viewportHeight.value) / props.itemHeight) + props.overscan))

const visibleSlice = computed(() => {
  const out: Array<{ item: T; index: number; top: number }> = []
  for (let i = startIdx.value; i < endIdx.value; i++) {
    out.push({ item: props.items[i], index: i, top: i * props.itemHeight })
  }
  return out
})
</script>

<template>
  <div
    ref="scrollerRef"
    class="vlist-scroller"
    :style="{ maxHeight: `${height}px` }"
    @scroll.passive="onScroll"
  >
    <div class="vlist-spacer" :style="{ height: `${totalHeight}px` }">
      <div
        v-for="row in visibleSlice"
        :key="row.item.id"
        class="vlist-row"
        :style="{ transform: `translate3d(0, ${row.top}px, 0)`, height: `${itemHeight}px` }"
      >
        <slot :item="row.item" :index="row.index" />
      </div>
    </div>
  </div>
</template>

<style scoped>
.vlist-scroller {
  overflow-y: auto;
  overflow-x: hidden;
  position: relative;
  -webkit-overflow-scrolling: touch;
  contain: content;
}

.vlist-spacer {
  position: relative;
  width: 100%;
}

.vlist-row {
  position: absolute;
  top: 0;
  left: 0;
  right: 0;
  will-change: transform;
}
</style>
