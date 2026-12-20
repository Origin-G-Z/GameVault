// Steam 的 playtime_2weeks 为分钟；示例目录也用分钟保存，展示与筛选统一在这里解释。
export const TWO_WEEK_FILTERS = Object.freeze([
  '全部', '有游玩', '未游玩', '不足 1 小时', '1–5 小时', '5–20 小时', '20 小时以上',
])

export function formatPlaytime(minutes) {
  const value = Math.max(0, Math.round(Number(minutes) || 0))
  if (!value) return '0 小时'
  if (value < 60) return `${value} 分钟`
  return `${(value / 60).toLocaleString('zh-CN', { maximumFractionDigits: 1 })} 小时`
}

export function totalHours(minutes) {
  return Math.max(0, Number(minutes) || 0) / 60
}

export function matchesTwoWeeks(minutes, filter) {
  const value = Math.max(0, Number(minutes) || 0)
  if (filter === '有游玩') return value > 0
  if (filter === '未游玩') return value === 0
  if (filter === '不足 1 小时') return value > 0 && value < 60
  if (filter === '1–5 小时') return value >= 60 && value < 300
  if (filter === '5–20 小时') return value >= 300 && value < 1200
  if (filter === '20 小时以上') return value >= 1200
  return true
}
