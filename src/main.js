import { createApp } from 'vue'
import App from './App.vue'
import { installCoverTransition } from './coverTransition.js'

installCoverTransition(document.body.dataset.page)

createApp(App).mount('#gamevault')
