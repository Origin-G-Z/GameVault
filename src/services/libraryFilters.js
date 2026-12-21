import { TWO_WEEK_FILTERS, matchesTwoWeeks } from './playtime.js'

export function matchesLibraryFilters(game, filters, except) {
  return (except === 'platform' || filters.platform === '全部' || game.platforms.includes(filters.platform)) &&
    (except === 'genre' || filters.genre === '全部' || game.genres.includes(filters.genre)) &&
    (except === 'twoWeeks' || matchesTwoWeeks(game.twoWeeksMinutes, filters.twoWeeks))
}

// 同组换选时替换旧条件，因此计数只受其他筛选组、收藏范围和搜索词影响。
export function countFilterOptions(searchResults, filters) {
  const result = {}
  for (const type of ['platform', 'genre', 'twoWeeks']) {
    const tally = new Map()
    for (const game of searchResults) {
      if (!matchesLibraryFilters(game, filters, type)) continue
      const tags = type === 'twoWeeks'
        ? TWO_WEEK_FILTERS.filter(value => matchesTwoWeeks(game.twoWeeksMinutes, value))
        : ['全部', ...(type === 'platform' ? game.platforms : game.genres)]
      for (const tag of new Set(tags)) tally.set(tag, (tally.get(tag) || 0) + 1)
    }
    result[type] = tally
  }
  return result
}
