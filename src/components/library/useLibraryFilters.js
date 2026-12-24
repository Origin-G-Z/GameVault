import { computed, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'
import { games, favorites, recent, links, headerQuery } from '../../store.js'
import { TWO_WEEK_FILTERS } from '../../services/playtime.js'
import { countFilterOptions, matchesLibraryFilters } from '../../services/libraryFilters.js'

export const sortOptions = [
  { value: 'default', label: '默认排序' },
  { value: 'hours', label: '按时长', compare: (a, b) => (b.hours ?? 0) - (a.hours ?? 0) },
  {
    value: 'twoWeeks', label: '按近两周',
    compare: (a, b) => (b.twoWeeksMinutes ?? 0) - (a.twoWeeksMinutes ?? 0) ||
      (b.hours ?? 0) - (a.hours ?? 0) || a.title.localeCompare(b.title, 'zh'),
  },
  { value: 'rating', label: '按评分', compare: (a, b) => (b.rating ?? 0) - (a.rating ?? 0) },
  { value: 'title', label: '按名称', compare: (a, b) => a.title.localeCompare(b.title, 'zh') }
]

const genreLimit = 10

// 按数量排列标签，同数量时保持中文名称顺序。
function tagsByCount(field) {
  const count = new Map()
  for (const game of games) {
    for (const tag of game[field]) count.set(tag, (count.get(tag) || 0) + 1)
  }
  count.delete('全部')
  return [...count.keys()].sort((a, b) => count.get(b) - count.get(a) || a.localeCompare(b, 'zh'))
}

export function useLibraryFilters() {
  const catalog = computed(() => new Map(games.map(game => [game.id, game])))
  const numbers = computed(() => new Map(games.map(({ id }, index) => [id, String(index + 1).padStart(2, '0')])))
  const hours = computed(() => games.reduce((sum, game) => sum + (game.playtimeMinutes == null ? game.hours : game.playtimeMinutes / 60), 0))
  const totalHours = computed(() => Number.isInteger(hours.value) ? String(hours.value) : hours.value.toFixed(1))
  const twoWeeksMinutes = computed(() => games.reduce((sum, game) => sum + (Number(game.twoWeeksMinutes) || 0), 0))
  const twoWeeksCount = computed(() => games.filter(game => (Number(game.twoWeeksMinutes) || 0) > 0).length)
  const recentGames = computed(() => recent.value.map(id => catalog.value.get(id)).filter(Boolean).slice(0, 5))
  const favoriteIds = computed(() => new Set(favorites.value))
  const filters = reactive({})
  const query = computed(() => headerQuery.value.trim())
  const view = ref('grid')
  const filtersOpen = ref(false)
  const expanded = ref(false)
  const platforms = computed(() => ['全部', ...tagsByCount('platforms')])
  const genreTags = computed(() => tagsByCount('genres'))
  const allowed = computed(() => new Map([
    ['tab', ['all', 'fav']],
    ['twoWeeks', TWO_WEEK_FILTERS],
    ['genre', ['全部', ...genreTags.value]],
    ['platform', platforms.value]
  ]))

  function readParams() {
    const params = new URLSearchParams(location.search)
    headerQuery.value = (params.get('q') || '').trim()
    filters.platform = params.get('platform') || '全部'
    filters.genre = params.get('genre') || '全部'
    filters.tab = params.get('tab') === 'fav' ? 'fav' : 'all'
    filters.twoWeeks = TWO_WEEK_FILTERS.includes(params.get('twoWeeks')) ? params.get('twoWeeks') : '全部'
    filters.sort = sortOptions.find(opt => opt.value === params.get('sort'))?.value || 'default'
  }

  readParams()
  onMounted(() => window.addEventListener('popstate', readParams))
  onBeforeUnmount(() => window.removeEventListener('popstate', readParams))

  const params = computed(() => {
    const p = new URLSearchParams()
    if (query.value) p.set('q', query.value)
    if (filters.platform !== '全部') p.set('platform', filters.platform)
    if (filters.genre !== '全部') p.set('genre', filters.genre)
    if (filters.twoWeeks !== '全部') p.set('twoWeeks', filters.twoWeeks)
    if (filters.tab === 'fav') p.set('tab', 'fav')
    if (filters.sort !== 'default') p.set('sort', filters.sort)
    return p
  })

  links.update(params.value)
  watch(params, current => {
    links.update(current)
    const url = new URL(location.href)
    for (const key of ['q', 'platform', 'genre', 'twoWeeks', 'tab', 'sort', 'pick']) url.searchParams.delete(key)
    current.forEach((value, key) => url.searchParams.set(key, value))
    try { history.replaceState(history.state, '', url) }
    catch { /* 某些离线浏览器禁止修改本地文件地址。 */ }
  })

  try { if (localStorage.getItem('gv_view') === 'list') view.value = 'list' }
  catch { /* 禁止存储时保留本页的切换。 */ }
  watch(view, mode => {
    try { localStorage.setItem('gv_view', mode) }
    catch { /* 不影响当前视图。 */ }
  })

  const searchResults = computed(() => {
    const needle = query.value.toLowerCase()
    return games.filter(game => (filters.tab !== 'fav' || favoriteIds.value.has(game.id)) &&
      (!needle || game.title.toLowerCase().includes(needle) || game.en.toLowerCase().includes(needle) ||
        (game.steamAppId != null && String(game.steamAppId) === needle)))
  })

  const counts = computed(() => filtersOpen.value ? countFilterOptions(searchResults.value, filters) : {})

  const visibleGames = computed(() => {
    const matches = searchResults.value.filter(game => matchesLibraryFilters(game, filters))
    const compare = sortOptions.find(option => option.value === filters.sort)?.compare
    return compare ? matches.sort(compare) : matches
  })

  const groups = computed(() => {
    const genres = genreTags.value
    const visible = expanded.value ? genres : genres.slice(0, genreLimit)
    // 收起时仍展示选中的冷门类型，避免用户看不到生效的筛选条件。
    if (!expanded.value && genres.includes(filters.genre) && !visible.includes(filters.genre)) {
      visible.push(filters.genre)
    }
    return [
      { type: 'platform', label: '平台', tags: platforms.value },
      { type: 'twoWeeks', label: '近两周', tags: TWO_WEEK_FILTERS },
      {
        type: 'genre', label: '类型', tags: ['全部', ...visible],
        expandable: genres.length > genreLimit, hidden: genres.length - visible.length
      }
    ]
  })

  const chips = computed(() => {
    const result = []
    if (query.value) result.push({ key: 'q', label: '关键词', value: query.value })
    if (filters.tab === 'fav') result.push({ key: 'tab', value: '我喜欢的' })
    if (filters.platform !== '全部') result.push({ key: 'platform', label: '平台', value: filters.platform })
    if (filters.genre !== '全部') result.push({ key: 'genre', label: '类型', value: filters.genre })
    if (filters.twoWeeks !== '全部') result.push({ key: 'twoWeeks', label: '近两周', value: filters.twoWeeks })
    return result
  })

  function clearFilter(key) {
    if (key === 'all' || key === 'q') headerQuery.value = ''
    if (key === 'all' || key === 'tab') filters.tab = 'all'
    if (key === 'all' || key === 'platform') filters.platform = '全部'
    if (key === 'all' || key === 'genre') filters.genre = '全部'
    if (key === 'all' || key === 'twoWeeks') filters.twoWeeks = '全部'
  }

  function reset() {
    clearFilter('all')
    expanded.value = false
    filtersOpen.value = false
  }

  function applyFilter(kind, value) {
    if (!allowed.value.get(kind)?.includes(value)) return false
    filters[kind] = value
    return true
  }

  return {
    numbers, totalHours, twoWeeksMinutes, twoWeeksCount, recentGames, favoriteIds, visibleGames, query, filters, groups, chips,
    counts, genreLimit, view, filtersOpen, expanded, clearFilter, reset, applyFilter
  }
}
