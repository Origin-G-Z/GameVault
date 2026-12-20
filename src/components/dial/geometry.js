// 刻度、面板和指针共用一个 1000 × 1000 的坐标系，正北为零度。
export const bearings = [-54, 54, 90, 126, 234, 270]
export const radians = Math.PI / 180
export const number = i => String(i + 1).padStart(2, '0')
export const distance = (from, to) => ((to - from + 540) % 360) - 180

export function point(radius, degrees) {
  const x = 500 + radius * Math.sin(degrees * radians)
  const y = 500 - radius * Math.cos(degrees * radians)
  return [+x.toFixed(2), +y.toFixed(2)]
}

// 面板外移时文字沿同一方位移动，避免随面板一起旋转。
export const labels = bearings.map(angle => {
  const [x, y] = point(418, angle)
  return {
    left: x / 10 + '%',
    top: y / 10 + '%',
    '--dx': (x - 500) / 190 + 'cqw',
    '--dy': (y - 500) / 190 + 'cqw',
  }
})

export const glyphs = {
  home: 'M12 1 22 6.7v10.6L12 23 2 17.3V6.7Zm0 3L6 7.4l6 3.4 6-3.4Zm-7.5 5.5V16l6.2 3.6V13Zm15 0-6.2 3.6v6.5l6.2-3.6Z',
  library: 'M1 4h8l2 2h11v2H5L1 18Zm5 6h18l-4 10H2Zm3 3v1.5H7.5v1.7H9v1.5h1.7v-1.5h1.5v-1.7h-1.5V13Zm6.2 2.4V17H17v-1.6Zm2.3-2.2V15h1.8v-1.8Z',
  fav: 'm12 21.6-10-10V5.8L5.1 2.7h4.2L12 5.4l2.7-2.7h4.2L22 5.8v5.8Zm-8-12h4.4l1.5-2.3 2.6 6 1.9-3.7H20V11h-4.7l-3 5.8-2.8-6.4-.5.6H4Z',
  stats: 'M1 3h22v15H1Zm4 7v5h2.5v-5Zm5.7-4v9h2.6V6Zm5.8 2v7H19V8ZM9 19h6l.6 1.2H20V22H4v-1.8h4.4Z',
  lucky: 'M3 2h18l2 2v16l-2 2H3l-2-2V4Zm2 3v3h3V5Zm11 0v3h3V5Zm-5.5 5.5v3h3v-3ZM5 16v3h3v-3Zm11 0v3h3v-3Z',
  profile: 'M1 4h22v16H1Zm6.5 2.5a2.8 2.8 0 1 0 0 5.6 2.8 2.8 0 1 0 0-5.6ZM3 17.5h9v-1q0-3.1-4.5-3.1T3 16.5ZM14 7h7v2h-7Zm0 4h5v2h-5Zm0 4h7v2h-7Z'
}
