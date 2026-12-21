<script setup>
defineProps({ name: { type: String, required: true } })
</script>

<template>
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-width="2.2" aria-hidden="true">
    <template v-if="name === 'home'"><path d="M3 10 12 3l9 7v10H3Z"/><path d="M10 20v-6h4v6"/></template>
    <template v-else-if="name === 'library'"><path d="M2 4h6v16H2zM11 4h3v16h-3zM16 5l3-1 3 15-3 1Z"/></template>
    <template v-else-if="name === 'sort'"><path d="M7 4v16l-4-4m4 4 4-4m6 4V4l-4 4m4-4 4 4"/></template>
    <template v-else-if="name === 'pulse'"><path d="M2 12h5l3-8 4 16 3-8h5"/></template>
    <template v-else-if="name === 'reset'"><path d="M4 10a8 8 0 1 1 2 8M4 4v6h6"/></template>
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
    <template v-else-if="name === 'mail'"><path d="M2 5h20v14H2zM3 6l9 7 9-7"/></template>
    <template v-else-if="name === 'id'"><path d="M2 5h20v14H2zM14 10h5m-5 4h3M5 16q3-5 6 0M6 10a2 2 0 1 1 4 0 2 2 0 1 1-4 0"/></template>
    <template v-else-if="name === 'tag'"><path d="M5 9h15M4 15h15M10 4 7 20M17 4l-3 16"/></template>
    <template v-else-if="name === 'eye'"><path d="M2 12Q12 -3 22 12 12 27 2 12ZM9 12a3 3 0 1 0 6 0 3 3 0 1 0-6 0"/></template>
    <template v-else-if="name === 'hidden'"><path d="M3 3l18 18M2 12Q5 7 7 7M10 5Q17 4 22 12L19 16M2 12Q9 22 16 18"/></template>
    <template v-else-if="name === 'check'"><path d="m4 12 5 5L20 6"/></template>
    <template v-else-if="name === 'arrow'"><path d="M3 12h17m-6-6 6 6-6 6"/></template>
    <template v-else-if="name === 'comment'"><path d="M3 4h18v13H10l-6 4v-4H3zM7 9h10M7 13h6"/></template>
    <template v-else-if="name === 'like'"><path d="M7 10v10H3V10zm0 0 4.3-7.1a1.6 1.6 0 0 1 2.9 1.2L13 9h5.6a2 2 0 0 1 2 2.4l-1.2 6.4a2.2 2.2 0 0 1-2.2 2.2H7"/></template>
    <template v-else-if="name === 'reply'"><path d="M10 5 3 12l7 7M4 12h10q7 0 7 7"/></template>
    <template v-else-if="name === 'delete'"><path d="M3 6h18M9 6V3h6v3m-10 0 1 15h12l1-15M10 10v7m4-7v7"/></template>
    <template v-else-if="name === 'send'"><path d="m3 10 18-7-7 18-3-8-8-3Zm8 3L21 3"/></template>
    <template v-else-if="name === 'shield'"><path d="M12 2 3.5 5.5V12q0 6 8.5 10 8.5-4 8.5-10V5.5Z M8.5 12l2.4 2.4 5-5"/></template>
    <template v-else-if="name === 'edit'"><path d="M4 16 17 3l4 4L8 20H4zm10-10 4 4M13 21h8"/></template>
    <template v-else-if="name === 'medal'"><path d="M6 3h12v5q0 7-6 7t-6-7zM6 5H2q0 7 5 7m11-7h4q0 7-5 7m-5 3v5m-5 1h10"/></template>
    <template v-else-if="name === 'upload'"><path d="M12 16V3L7 8m5-5 5 5M4 15v6h16v-6"/></template>
  </svg>
</template>
