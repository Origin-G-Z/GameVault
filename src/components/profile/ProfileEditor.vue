<script setup>
import { computed, onBeforeUnmount, reactive, ref, shallowRef } from 'vue'
import { user, assetRoot, saveProfile, notify } from '../../store.js'
import { portrait, scenes } from '../../services/player.js'
import SiteIcon from '../SiteIcon.vue'
import ProfileDialog from './ProfileDialog.vue'

const props = defineProps({ scene: String })
const emit = defineEmits(['close'])
const draft = reactive({
  displayName: user.value.displayName, signature: user.value.signature,
  scene: props.scene, avatar: user.value.avatar,
})
const busy = ref(false)
const error = ref('')
const zoom = ref(1)
const preview = computed(() => portrait(draft.avatar, assetRoot))
const file = ref(null)
const photo = shallowRef(null)
function clearPhoto() {
  photo.value?.close()
  photo.value = null
  zoom.value = 1
}
onBeforeUnmount(clearPhoto)
function crop() {
  const image = photo.value
  const box = document.createElement('canvas')
  box.width = box.height = 160
  const side = Math.min(image.width, image.height) / zoom.value
  box.getContext('2d').drawImage(image, (image.width - side) / 2, (image.height - side) / 2, side, side, 0, 0, 160, 160)
  draft.avatar = box.toDataURL('image/jpeg', 0.84)
}

async function upload(event) {
  const image = event.target.files[0]
  if (!image) return
  event.target.value = ''
  if (image.size > 5 * 1024 * 1024 || !['image/png', 'image/jpeg', 'image/webp'].includes(image.type)) {
    error.value = '请选择不超过 5 MB 的 JPG、PNG 或 WebP 图片'
    return
  }
  busy.value = true
  error.value = ''
  try {
    clearPhoto()
    photo.value = await createImageBitmap(image)
    crop()
  } catch { error.value = '无法读取这张图片，请换一张试试' }
  finally { busy.value = false }
}
async function submit() {
  if (busy.value) return
  if (!draft.displayName.trim()) { error.value = '请输入显示名称'; return }
  busy.value = true
  try {
    await saveProfile(draft)
    notify('个人资料已更新')
    emit('close')
  } catch (e) { error.value = e.message }
  finally { busy.value = false }
}
</script>

<template>
  <ProfileDialog title="编辑资料" :busy="busy" @close="emit('close')">
    <form class="pf-form" @submit.prevent="submit">
      <div class="pf-edit-art" :style="{ backgroundImage: 'url(' + portrait(draft.scene, assetRoot) + ')' }">
        <span class="pf-avatar"><img v-if="preview" :src="preview" alt=""><template v-else>{{ Array.from(draft.displayName)[0] }}</template></span>
        <strong>{{ draft.displayName }}</strong>
      </div>
      <div class="pf-tools">
        <input ref="file" type="file" hidden accept="image/png,image/jpeg,image/webp" @change="upload">
        <button type="button" class="pf-secondary" :disabled="busy" @click="file.click()"><SiteIcon name="upload" />上传头像</button>
        <button type="button" class="pf-secondary" :disabled="busy" @click="clearPhoto(); draft.avatar = draft.scene">使用封面</button>
        <button type="button" class="pf-text" :disabled="busy" @click="clearPhoto(); draft.avatar = ''">恢复默认</button>
      </div>
      <label v-if="photo">缩放头像<input v-model.number="zoom" type="range" min="1" max="3" step=".05" @input="crop"></label>
      <label>显示名称<input v-model="draft.displayName" required maxlength="32" autocomplete="nickname" placeholder="输入昵称"></label>
      <label>个人签名 <small>{{ draft.signature.length }} / 96</small>
        <textarea v-model="draft.signature" rows="2" maxlength="96" placeholder="写下一句喜欢的游戏台词…"></textarea>
      </label>
      <fieldset><legend>档案封面</legend><div class="pf-scenes">
        <button v-for="(label, name) in scenes" :key="name" type="button" :aria-pressed="draft.scene === name"
                @click="draft.scene = name"><img :src="portrait(name, assetRoot)" alt="">{{ label }}</button>
      </div></fieldset>
      <p v-if="error" class="pf-error" role="alert">{{ error }}</p>
      <button class="pf-primary" :disabled="busy">{{ busy ? '处理中…' : '保存修改' }}<SiteIcon name="check" /></button>
    </form>
  </ProfileDialog>
</template>
