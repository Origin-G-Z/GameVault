<script setup>
defineProps({ name: { type: String, required: true } })
</script>

<template>
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-width="2.2" aria-hidden="true">
    <template v-if="name === 'home'"><path d="M3 10 12 3l9 7v10H3Z"/><path d="M10 20v-6h4v6"/></template>
    <template v-else-if="name === 'library'"><path d="M2 4h6v16H2zM11 4h3v16h-3zM16 5l3-1 3 15-3 1Z"/></template>
    <template v-else-if="name === 'stats'"><path d="M3 2v19h19M8 16V9m5 7V3m5 13V7"/></template>
    <template v-else-if="name === 'featured'"><path d="m12 2 3 6.7 7 .9-5.2 5 .9 7-5.7-3.5-5.9 3.5.9-7-5-5 7-.9Z"/></template>
    <template v-else-if="name === 'journey'"><path d="m2 6 7-3 6 3 7-3v15l-7 3-6-3-7 3ZM9 3v15m6-12v15"/></template>
    <template v-else-if="name === 'compass'"><circle cx="12" cy="12" r="9" stroke-width="1.1"/><path stroke-width="1.5" d="M12 0v4m0 16v4M0 12h4m16 0h4"/><path class="needle" d="M18 5 14 14 5 19l4.5-10Z" fill="currentColor" stroke="none"/></template>
    <template v-else-if="name === 'lucky'"><rect x="3" y="3" width="18" height="18" rx="2"/><path d="M7 7h.5m9 0h.5M12 12h.5M7 17h.5m9 0h.5"/></template>
    <template v-else-if="name === 'close'"><path d="M5 5l14 14M5 19 19 5"/></template>
    <template v-else-if="name === 'user'"><circle cx="12" cy="8" r="4"/><path d="M4.5 21c.8-4 3.8-6 7.5-6s6.7 2 7.5 6"/></template>
    <template v-else-if="name === 'lock'"><rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/></template>
    <template v-else-if="name === 'chevron'"><path d="m6 9 6 6 6-6"/></template>
    <template v-else-if="name === 'logout'"><path d="M10 4H4v16h6M14 8l4 4-4 4m4-4H9"/></template>
  </svg>
</template>
