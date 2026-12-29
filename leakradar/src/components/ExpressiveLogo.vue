<script setup lang="ts">
withDefaults(defineProps<{ size?: number }>(), { size: 42 })
</script>

<template>
  <svg
    :width="size"
    :height="size"
    viewBox="0 0 64 64"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    class="lr-logo"
    aria-hidden="true"
  >
    <circle cx="29" cy="31" r="21" class="lr-planet" />
    <ellipse cx="29" cy="31" rx="10" ry="21" class="lr-meridian" />
    <line x1="8" y1="31" x2="50" y2="31" class="lr-meridian" />
    <path d="M12 20.5C17 23.2 22.8 24.5 29 24.5C35.2 24.5 41 23.2 46 20.5" class="lr-meridian" />
    <path
      d="M43 24L57 29.2V39.2C57 48.2 50.8 54.6 43 58C35.2 54.6 29 48.2 29 39.2V29.2L43 24Z"
      class="lr-shield"
    />
    <path d="M37.4 40.8L41.4 44.8L49.2 36.2" class="lr-check" />
  </svg>
</template>

<style scoped>
.lr-logo {
  display: block;
  flex-shrink: 0;
  filter: drop-shadow(0 6px 14px rgba(79, 55, 201, 0.25));
}
.lr-planet {
  fill: var(--md-sys-color-primary);
}
.lr-meridian {
  stroke: var(--md-sys-color-primary-container);
  stroke-width: 2.3;
  fill: none;
  opacity: 0.9;
}
.lr-shield {
  fill: var(--md-sys-color-tertiary);
  stroke: var(--md-sys-color-surface);
  stroke-width: 3;
  stroke-linejoin: round;
}
.lr-check {
  stroke: var(--md-sys-color-on-tertiary);
  stroke-width: 3.1;
  stroke-linecap: round;
  stroke-linejoin: round;
}
</style>
