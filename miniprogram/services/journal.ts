import { createJournal } from '../domain/journal'

export const journal = createJournal({
  read: key => wx.getStorageSync(key),
  write: (key, visits) => wx.setStorageSync(key, visits)
})

export function reportError(error: unknown) {
  console.error('到访记录操作失败', error)
  wx.showToast({ title: '操作失败，请检查本机存储或年月', icon: 'none' })
}
