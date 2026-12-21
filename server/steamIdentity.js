import { normalizeSteamId } from '../src/services/identity.js'
import { steamFetch } from './steamProxy.js'

const endpoint = 'https://steamcommunity.com/openid/login'
const ns = 'http://specs.openid.net/auth/2.0'
const select = ns + '/identifier_select'

export function steamLoginURL(origin, returnTo) {
  const params = new URLSearchParams({
    'openid.ns': ns, 'openid.mode': 'checkid_setup', 'openid.realm': origin + '/',
    'openid.return_to': returnTo, 'openid.identity': select, 'openid.claimed_id': select,
  })
  return endpoint + '?' + params
}

// 只向固定的 Steam 端点回验。调用方还须原子消费绑定到当前会话的 state。
export async function verifySteamIdentity(query, returnTo, request = steamFetch, now = Date.now()) {
  const data = new URLSearchParams()
  for (const [key, value] of Object.entries(query)) {
    if (!key.startsWith('openid.')) continue
    if (typeof value !== 'string') return ''
    data.set(key, value)
  }
  const get = key => data.get('openid.' + key)
  if (get('ns') !== ns || get('mode') !== 'id_res' || get('op_endpoint') !== endpoint ||
      get('return_to') !== returnTo || get('claimed_id') !== get('identity') || !get('sig')) return ''
  const signed = new Set(get('signed')?.split(','))
  const required = ['op_endpoint', 'claimed_id', 'identity', 'return_to', 'response_nonce', 'assoc_handle']
  if (required.some(key => !signed.has(key) || !get(key))) return ''
  const issued = Date.parse(get('response_nonce').slice(0, 20))
  if (!Number.isFinite(issued) || Math.abs(issued - now) > 5 * 60000) return ''
  const id = normalizeSteamId(get('claimed_id').match(/^https?:\/\/steamcommunity\.com\/openid\/id\/(\d{17})$/)?.[1])
  if (!id) return ''
  data.set('openid.mode', 'check_authentication')
  const result = await request(endpoint, {
    method: 'POST', body: data, redirect: 'error', signal: AbortSignal.timeout(10000),
  })
  return result.ok && /^is_valid:true\r?$/m.test(await result.text()) ? id : ''
}
