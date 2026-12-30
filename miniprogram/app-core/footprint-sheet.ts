// 拖动只作用于面板顶部，明细区滚动不会改变面板高度。
export const halfHeight = 45
export const fullHeight = 82

export function dragHeight(start:number, deltaY:number, viewport:number) {
  return Math.max(12, Math.min(fullHeight, Math.round(start - deltaY * 100 / Math.max(viewport,1))))
}

export function settleHeight(start:number, deltaY:number) {
  if (deltaY >= 44) return 0
  if (deltaY <= -36) return fullHeight
  return start
}
