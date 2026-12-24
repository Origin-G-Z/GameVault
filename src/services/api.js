// 用户身份由服务端会话确定。此处不读取 AI 服务的配置。
export class ApiError extends Error {
  constructor(status, message) {
    super(message)
    this.status = status
  }
}

export function createApi(baseURL, request = fetch) {
  const base = baseURL.trim().replace(/\/+$/, '')
  async function send(path, method = 'GET', payload, timeoutMs = 12000) {
    const controller = new AbortController()
    const timeout = setTimeout(() => controller.abort(), timeoutMs)
    try {
      const headers = {
        Accept: 'application/json',
        ...(method === 'GET' ? {} : { 'X-Requested-With': 'GameVault' }),
      }
      if (payload !== undefined) headers['Content-Type'] = 'application/json'
      const response = await request(base + path, {
        method, credentials: 'include', signal: controller.signal, cache: 'no-store',
        headers,
        body: payload === undefined ? undefined : JSON.stringify(payload),
        keepalive: method !== 'GET',
      })
      const text = await response.text()
      let data = null
      if (text) {
        try { data = JSON.parse(text) }
        catch {
          if (response.ok) throw new Error('接口响应格式有误，请检查 API 地址')
        }
      }
      if (!response.ok) {
        const message = {
          401: '请先登录后再操作',
          403: '当前用户没有操作权限',
          404: '找不到请求的资源',
          429: '请求过于频繁，请稍后重试',
        }[response.status]
        const detail = data && typeof data.error === 'string' ? data.error : ''
        throw new ApiError(response.status, detail || message || `服务器返回错误（${response.status}）`)
      }
      return data
    } catch (error) {
      if (error instanceof ApiError) throw error
      if (error?.message === '接口响应格式有误，请检查 API 地址') throw error
      throw new Error(controller.signal.aborted ? '请求超时，请重试' : '无法连接到服务器，请检查网络')
    } finally {
      clearTimeout(timeout)
    }
  }

  return {
    updateProfile: data => send('/me/profile', 'PUT', data),
    activity: (kind, offset) => send('/me/activity?kind=' + encodeURIComponent(kind) + '&offset=' + offset),
    verifyEmail: () => send('/me/email', 'POST', undefined, 35000),
    verifySteam: () => send('/me/steam/verify', 'POST'),
    forgot: email => send('/auth/forgot', 'POST', { email }),
    confirm: data => send('/auth/confirm', 'POST', data),
    password: data => send('/me/password', 'PUT', data),
    revoke: () => send('/me/sessions', 'DELETE'),
    listGames: () => send('/games'),
    listCatalog: () => send('/games?scope=all'),
    steamCatalog: params => send('/games/steam-catalog?' + new URLSearchParams(params), 'GET', undefined, 90000),
    loadReview: id => send(`/games/${encodeURIComponent(id)}/review`),
    readComments: id => send(`/games/${encodeURIComponent(id)}/comments`),
    addComment: (id, payload) => send(`/games/${encodeURIComponent(id)}/comments`, 'POST', payload),
    removeComment: commentId => send(`/comments/${encodeURIComponent(commentId)}`, 'DELETE'),
    likeComment: commentId => send(`/comments/${encodeURIComponent(commentId)}/like`, 'PUT'),
    unlikeComment: commentId => send(`/comments/${encodeURIComponent(commentId)}/like`, 'DELETE'),
    submitFeedback: payload => send('/feedback', 'POST', payload, 30000),
    async readProfile() {
      try {
        return await send('/me')
      } catch (error) {
        if (error.status === 401) return null
        throw error
      }
    },
    setFavorite: (id, selected) => send(`/me/favorites/${encodeURIComponent(id)}`, selected ? 'PUT' : 'DELETE'),
    recordVisit: id => send(`/me/recent/${encodeURIComponent(id)}`, 'POST'),
    setRating: (id, score) => send(`/me/ratings/${encodeURIComponent(id)}`, 'PUT', { score }),
    clearRating: id => send(`/me/ratings/${encodeURIComponent(id)}`, 'DELETE'),
    steamHistory: () => send('/me/steam/history'),
    getSteamLibrary: () => send('/me/steam'),
    achievements: appId => send('/me/steam/achievements/' + encodeURIComponent(appId), 'GET', undefined, 18000),
    // Steam 请求失败时服务端会超时重试一次，等待时间要覆盖两次上游请求。
    syncSteamLibrary: (summary = false) => send('/me/steam/sync', 'POST', summary ? { summary: true } : undefined, 45000),
    login: credentials => send('/auth/login', 'POST', credentials),
    register: details => send('/auth/register', 'POST', details),
    logout: () => send('/auth/logout', 'POST'),
  }
}
