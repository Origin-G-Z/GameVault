// 远程记录只提供数据，不能指定要执行的脚本或模板。
export function normalizeGames(items, root) {
  if (!Array.isArray(items)) throw new Error('游戏列表格式有误')
  const ids = new Set()
  const labels = arr => Array.isArray(arr) ? [...new Set(arr.filter(s => typeof s === 'string' && s.trim()))] : []
  const text = s => typeof s === 'string' ? s : ''
  const numeric = n => Number.isFinite(Number(n)) ? Number(n) : 0
  const optionalNumber = n => n === null || n === undefined || n === '' ? null : numeric(n)
  return items.map(item => {
    const id = String(item?.id ?? '')
    if (!/^[\w-]+$/.test(id) || ids.has(id) || !text(item.title).trim()) {
      throw new Error('游戏 ID 重复或基础信息不完整')
    }
    ids.add(id)
    let cover = root + 'image/vault.svg'
    const path = text(item.cover)
    if (/^https?:\/\//i.test(path) || /^\/(?!\/)/.test(path)) cover = path
    else if (/^(?:\.\/)?image\//.test(path)) cover = root + path.replace(/^\.\//, '')
    const rating = optionalNumber(item.rating)
    const ratingCount = Math.max(0, Math.floor(numeric(item.ratingCount)))
    const myRating = optionalNumber(item.myRating)
    const steamAppId = optionalNumber(item.steamAppId)
    const twoWeeksMinutes = optionalNumber(item.twoWeeksMinutes ?? item.steamTwoWeeksMinutes)
    return {
      id, title: item.title, en: text(item.en) || item.title, desc: text(item.desc), cover,
      rating: rating == null ? null : Math.min(10, Math.max(0, rating)), hours: Math.max(0, numeric(item.hours)),
      playtimeMinutes: optionalNumber(item.playtimeMinutes),
      ratingCount,
      myRating: myRating == null ? null : Math.min(10, Math.max(0, myRating)),
      platforms: labels(item.platforms), genres: labels(item.genres), isFavorite: item.isFavorite === true,
      steamAppId: steamAppId == null ? null : steamAppId,
      twoWeeksMinutes: twoWeeksMinutes == null ? 0 : Math.max(0, twoWeeksMinutes),
      hasIntro: item.hasIntro !== false,
      inLibrary: item.inLibrary !== false,
    }
  })
}

export function normalizeProfile(profile, knownIds) {
  function list(ids) {
    if (!Array.isArray(ids)) throw new Error('个人记录格式有误')
    return [...new Set(ids.map(String))].filter(id => knownIds.has(id))
  }
  return { favorites: list(profile.favorites), recent: list(profile.recent).slice(0, 5) }
}

export function normalizeUser(value) {
  if (!value || typeof value !== 'object') return null
  const username = typeof value.username === 'string' ? value.username.trim() : ''
  const id = String(value.id ?? '')
  if (!id || !username) return null
  const displayName = typeof value.displayName === 'string' && value.displayName.trim()
    ? value.displayName.trim()
    : username
  return {
    id,
    username,
    displayName,
    scene: value.scene || 'frontier',
    avatar: value.avatar || '',
    signature: value.signature || '',
    joinedAt: value.joinedAt,
    emailVerified: value.emailVerified === true,
    steamVerified: value.steamVerified === true,
    email: typeof value.email === 'string' ? value.email : '',
    steamId: typeof value.steamId === 'string' ? value.steamId : '',
  }
}
