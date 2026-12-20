export const scenes = { frontier: '雪境前线', airfield: '空港基地', relay: '远方信标', coast: '海岸环线' }

export function cleanProfile(input) {
  if (!input || !['displayName', 'signature', 'scene', 'avatar'].every(key => typeof input[key] === 'string')) return null
  const { scene, avatar } = input
  const displayName = input.displayName.trim()
  const signature = input.signature.trim()
  if (!displayName || displayName.length > 32 || signature.length > 96 || !Object.hasOwn(scenes, scene)) return null
  if (avatar && !Object.hasOwn(scenes, avatar) &&
      (avatar.length > 48000 || !/^data:image\/jpeg;base64,\/9j\/[a-zA-Z0-9+/]+=*$/.test(avatar))) return null
  return { scene, avatar, displayName, signature }
}

export function portrait(avatar, root) {
  if (Object.hasOwn(scenes, avatar)) return root + 'image/' + avatar + '.webp'
  return avatar?.startsWith('data:image/jpeg;base64,') ? avatar : ''
}

export function milestones(games, favorites, ratings, comments) {
  const hours = Math.floor(games.reduce((sum, game) => sum + game.hours, 0))
  return [
    ['初次连接', '同步游戏', games.length, 1, 'library'],
    ['收藏家', '收藏游戏', favorites, 5, 'featured'],
    ['百小时旅人', '累计小时', hours, 100, 'journey'],
    ['鉴赏家', '评分游戏', ratings, 10, 'stats'],
    ['留下回声', '发表讨论', comments, 5, 'comment'],
    ['千小时探索', '累计小时', hours, 1000, 'compass'],
  ].map(([title, label, value, total, icon]) => ({ title, label, value, total, icon, done: value >= total }))
}
