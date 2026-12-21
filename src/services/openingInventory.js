// 先同步再读游戏视图，保证同一次打开看到的时长、收藏和库存筛选一致。
export async function openingInventory(repo, profile, skip, completed) {
  let changes = completed?.changes || []
  let failure = ''
  let skipped = false
  if (!completed && profile?.user?.steamVerified && repo.syncSteamLibrary) {
    try {
      const request = repo.syncSteamLibrary(true)
      const result = await (skip ? Promise.race([request, skip]) : request)
      if (result) changes = result.changes || []
      else skipped = true
    } catch (error) {
      failure = error?.message || '请稍后重试'
    }
  }
  const list = await repo.listGames()
  const warning = failure
    ? 'Steam 同步失败：' + failure + (list.length ? '，已保留上次库存' : '')
    : skipped ? '已先显示上次库存，Steam 同步仍在后台进行' : ''
  return { list, warning, changes }
}
