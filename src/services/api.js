// 用户身份由服务端会话确定。此处不读取 AI 服务的配置。
export class ApiError extends Error {
  constructor(status, message) {
    super(message)
    this.status = status
  }
}

export function createApi(baseURL, request = fetch) {
  const base = baseURL.trim().replace(/\/+$/, '')
  async function send(path, method = 'GET') {
    const controller = new AbortController()
    const timeout = setTimeout(() => controller.abort(), 12000)
    try {
      const response = await request(base + path, {
        method, credentials: 'include', signal: controller.signal, cache: 'no-store',
        headers: { Accept: 'application/json', ...(method === 'GET' ? {} : { 'X-Requested-With': 'GameVault' }) },
        keepalive: method !== 'GET',
      })
      if (!response.ok) {
        const message = {
          401: '请先登录后再操作',
          403: '当前用户没有操作权限',
          404: '找不到请求的资源',
          429: '请求过于频繁，请稍后重试',
        }[response.status]
        throw new ApiError(response.status, message || `服务器返回错误（${response.status}）`)
      }
      if (method === 'GET') return await response.json()
    } catch (error) {
      if (error instanceof ApiError) throw error
      if (error instanceof SyntaxError) throw new Error('接口响应格式有误，请检查 API 地址')
      throw new Error(controller.signal.aborted ? '请求超时，请重试' : '无法连接到服务器，请检查网络')
    } finally {
      clearTimeout(timeout)
    }
  }

  return {
    listGames: () => send('/games'),
    loadReview: id => send(`/games/${encodeURIComponent(id)}/review`),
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
  }
}
