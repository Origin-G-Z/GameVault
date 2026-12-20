<script setup>
import { onMounted, onBeforeUnmount, ref } from 'vue'
import SiteIcon from '../SiteIcon.vue'

const props = defineProps({ title: String, busy: Boolean })
const emit = defineEmits(['close'])
const dialog = ref(null)
function close() {
  if (!props.busy) dialog.value.close()
}
onMounted(() => {
  dialog.value.showModal()
  document.dispatchEvent(new Event('gv-overlay'))
})
onBeforeUnmount(() => {
  dialog.value?.close()
  document.dispatchEvent(new Event('gv-overlay'))
})
</script>

<template>
  <Teleport to="body">
    <dialog ref="dialog" class="pf-dialog" aria-labelledby="pf-title" @cancel.prevent="close"
            @click.self="close" @close="emit('close')">
      <div>
        <header><h2 id="pf-title">{{ title }}</h2>
          <button type="button" aria-label="关闭" :disabled="busy" @click="close"><SiteIcon name="close" /></button>
        </header>
        <slot />
      </div>
    </dialog>
  </Teleport>
</template>
