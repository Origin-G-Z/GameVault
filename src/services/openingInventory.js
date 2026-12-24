// 先发出站内库存请求。Steam 请求独立完成，即使先失败也不会打断首屏。
export function openingInventory(repo, profile) {
  const list = repo.listGames()
  const sync = profile?.user?.steamVerified && repo.syncSteamLibrary
    ? repo.syncSteamLibrary(true).then(summary => ({ summary }), error => ({ error }))
    : null
  return { list, sync }
}
