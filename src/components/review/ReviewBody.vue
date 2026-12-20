<script setup>
import { ReviewText } from './content.js'

defineProps({ blocks: { type: Array, required: true } })
</script>

<template>
  <div class="game-body">
    <template v-for="(block, index) in blocks" :key="index">
      <h2 v-if="block.type === 'h2'" :id="block.id"><ReviewText :text="block.text" /></h2>
      <h3 v-else-if="block.type === 'h3'" :id="block.id"><ReviewText :text="block.text" /></h3>
      <p v-else-if="block.type === 'p'"><ReviewText :text="block.text" /></p>
      <blockquote v-else-if="block.type === 'quote'"><ReviewText :text="block.text" /></blockquote>
      <component :is="block.type" v-else-if="block.type === 'ul' || block.type === 'ol'">
        <li v-for="(item, i) in block.items" :key="i"><ReviewText :text="item" /></li>
      </component>
      <div v-else-if="block.type === 'table'" class="table-wrap">
        <table>
          <thead v-if="block.headers.length">
            <tr>
              <th v-for="(header, i) in block.headers" :key="i" scope="col">
                <ReviewText :text="header" />
              </th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="(row, r) in block.rows" :key="r">
              <td v-for="(cell, c) in row" :key="c"><ReviewText :text="cell" /></td>
            </tr>
          </tbody>
        </table>
      </div>
      <aside v-else-if="block.type === 'callout'" class="callout" :class="{ accent: block.tone === 'accent' }">
        <div v-if="block.title" class="callout-title"><ReviewText :text="block.title" /></div>
        <div><ReviewText :text="block.text" /></div>
      </aside>
      <figure v-else-if="block.type === 'image'" class="article-image">
        <img :src="block.src" :alt="block.alt || ''" loading="lazy">
        <figcaption v-if="block.caption" class="image-caption">
          <ReviewText :text="block.caption" />
        </figcaption>
      </figure>
      <section v-else-if="block.type === 'links'" class="link-cards">
        <div v-if="block.title" class="link-cards-title"><ReviewText :text="block.title" /></div>
        <div class="link-cards-grid">
          <a v-for="(item, i) in block.items" :key="i" class="link-card"
             :href="item.url" target="_blank" rel="noopener noreferrer">
            <span class="link-card-head">
              <span class="link-card-name"><ReviewText :text="item.name" /></span>
              <span v-if="item.tag" class="link-card-tag">{{ item.tag }}</span>
            </span>
            <span v-if="item.desc" class="link-card-desc"><ReviewText :text="item.desc" /></span>
            <span class="link-card-url">{{ item.host }}<span class="link-card-arrow" aria-hidden="true">↗</span></span>
          </a>
        </div>
        <p v-if="block.note" class="link-cards-note"><ReviewText :text="block.note" /></p>
      </section>
      <hr v-else-if="block.type === 'hr'">
    </template>
  </div>
</template>
