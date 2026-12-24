// 服务器提供 UTC+8 的日历日期，客户端只做日期算术，不受本机夏令时影响。
export function trendDays(today, days, range) {
  const end = Date.parse(today + 'T00:00:00Z')
  const byDate = new Map(days.map(day => [day.date, day.minutes]))
  return Array.from({ length: range }, (_, index) => {
    const date = new Date(end - (range - index - 1) * 86400000).toISOString().slice(0, 10)
    return { date, minutes: byDate.get(date) ?? null }
  })
}

export function demoHistory() {
  const today = new Date(Date.now() + 8 * 3600000).toISOString().slice(0, 10)
  const sample = [
    160, 90, 236, 128, 112, 324, 120, 268, 223, 96, 130, 168, 410, 243, 160, 310,
    75, 210, 168, 324, 204, 408, 240, 120, 306, 228, 390, 258, 186, 348,
  ]
  return { today, days: trendDays(today, [], 30).map(({ date }, i) => ({ date, minutes: sample[i] })) }
}
