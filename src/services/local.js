// 禁用存储时在当前页面保留操作。沿用 v6 的键和数据格式。
export const profileKeys = ['gv_favorites', 'gv_recent']

export function createLocalProfile(defaultFavorites) {
  const memory = new Map()
  function save(key, ids) {
    try {
      localStorage.setItem(key, JSON.stringify(ids))
      memory.delete(key)
    } catch {
      memory.set(key, ids)
    }
    return ids
  }
  function read(key, fallback) {
    if (memory.has(key)) return memory.get(key)
    try {
      const ids = JSON.parse(localStorage.getItem(key))
      if (Array.isArray(ids)) return ids
      if (ids === null && key === profileKeys[0]) save(key, fallback)
    } catch { /* 兼容损坏的旧记录及禁用存储的浏览器 */ }
    return fallback
  }

  const [favoriteKey, recentKey] = profileKeys
  const getFavorites = () => read(favoriteKey, defaultFavorites)
  const getRecent = () => read(recentKey, [])
  return {
    readProfile: () => ({ favorites: getFavorites(), recent: getRecent() }),
    toggleFavorite(id) {
      const ids = getFavorites()
      return save(favoriteKey, ids.includes(id) ? ids.filter(item => item !== id) : [...ids, id])
    },
    recordVisit(id) {
      return save(recentKey, [id, ...getRecent().filter(item => item !== id)].slice(0, 5))
    },
  }
}
