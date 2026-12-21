import { execFile } from 'node:child_process'
import tls from 'node:tls'
import { join } from 'node:path'
import { promisify } from 'node:util'
import { EnvHttpProxyAgent } from 'undici'

// Node 的默认根证书可能不包含 Windows 系统或安全软件安装的证书；在支持的版本中合并。
export function trustSystemCertificates() {
  if (typeof tls.getCACertificates !== 'function' || typeof tls.setDefaultCACertificates !== 'function') return false
  try {
    const certs = [...new Set([...tls.getCACertificates('default'), ...tls.getCACertificates('system')])]
    tls.setDefaultCACertificates(certs)
    return true
  } catch {
    return false
  }
}

// 只交给系统目标站点的源地址，不传入 Steam Key、用户参数或代理凭据。
async function windowsProxies(origins) {
  const shell = join(process.env.SystemRoot, 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe')
  const script = `
    $ErrorActionPreference = 'Stop'
    $proxy = [System.Net.WebRequest]::GetSystemWebProxy()
    $routes = @{}
    foreach ($origin in (ConvertFrom-Json $env:GV_ORIGINS)) {
      $target = [Uri]$origin
      if (!$proxy.IsBypassed($target)) {
        $address = $proxy.GetProxy($target)
        if ($address -and $address -ne $target) { $routes[$origin] = $address.AbsoluteUri }
      }
    }
    ConvertTo-Json -Compress -InputObject $routes
  `
  const { stdout } = await promisify(execFile)(shell, ['-NoProfile', '-NonInteractive', '-Command', script], {
    windowsHide: true, timeout: 5000,
    env: { SystemRoot: process.env.SystemRoot, TEMP: process.env.TEMP, GV_ORIGINS: JSON.stringify(origins) },
  })
  return JSON.parse(stdout)
}

export async function resolveSteamProxy(apiBase, env = process.env, platform = process.platform, lookup = windowsProxies) {
  const httpProxy = env.http_proxy || env.HTTP_PROXY || ''
  const httpsProxy = env.https_proxy || env.HTTPS_PROXY || ''
  const exclusions = env.no_proxy || env.NO_PROXY || ''
  const noProxy = [exclusions, 'localhost', '127.0.0.1', '[::1]'].join(',')
  if (exclusions.trim() === '*') return { source: '直连' }
  if (httpProxy || httpsProxy) {
    try {
      const agent = new EnvHttpProxyAgent({ httpProxy, httpsProxy, noProxy })
      return { source: '环境变量代理', agentFor: () => agent }
    } catch {
      throw new Error('Steam 代理配置无效，请检查 HTTP_PROXY 和 HTTPS_PROXY')
    }
  }
  if (platform !== 'win32' || env.GAMEVAULT_SYSTEM_PROXY === 'false') return { source: '直连' }

  const origins = new Set([new URL(apiBase).origin, 'https://steamcommunity.com'])
  try {
    const routes = await lookup([...origins])
    const agents = new Map()
    for (const origin of origins) {
      const proxy = routes[origin]
      if (!proxy) continue
      if (!['http:', 'https:'].includes(new URL(proxy).protocol)) throw new Error()
      agents.set(origin, new EnvHttpProxyAgent({ httpProxy: proxy, httpsProxy: proxy, noProxy }))
    }
    if (agents.size) return { source: 'Windows 系统代理', agentFor: url => agents.get(new URL(url).origin) }
    return { source: '直连' }
  } catch {
    return { source: '系统代理检测失败，使用直连' }
  }
}

let proxy

export async function configureSteamProxy(apiBase) {
  trustSystemCertificates()
  proxy = await resolveSteamProxy(apiBase)
  console.log('Steam 网络连接：' + proxy.source)
}

export function steamFetch(url, options) {
  const dispatcher = proxy?.agentFor?.(url)
  return fetch(url, dispatcher ? { ...options, dispatcher } : options)
}
