import { createContext, useContext } from 'react'
import { formatDay } from './records'
import type { Task } from './rooms'

export type Lang = 'ja' | 'en'

// Remembered on this phone like the worker's name; never sent anywhere.
const LANG_KEY = 'rwc.lang'

/** The saved language, or null when this phone has never chosen one. */
export function loadLang(): Lang | null {
  const saved = localStorage.getItem(LANG_KEY)
  return saved === 'ja' || saved === 'en' ? saved : null
}

export function saveLang(lang: Lang): void {
  localStorage.setItem(LANG_KEY, lang)
}

const WEEKDAYS_EN = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']

/**
 * Block reasons are stored in Japanese whatever the screen language, so the records and the report stay
 * consistent. English screens show a translation; a reason typed by hand is shown as typed.
 */
export const BLOCK_REASONS = ['長期滞在', '客室使用中', 'ホテルの指示'] as const
const BLOCK_REASON_EN: Record<string, string> = {
  長期滞在: 'Long-stay guest',
  客室使用中: 'Room in use',
  ホテルの指示: 'Hotel instruction',
}

const ja = {
  task: { door: 'ドアSW バイパス', sensor: '人感センサー 消音対策', np: 'ナイトパネル 反応遅延対策' } as Record<Task, string>,
  taskShort: { door: 'ドア', sensor: '人感', np: 'NP' } as Record<Task, string>,
  blockReason: (reason: string) => reason,

  // Worker name and language
  nameTitle: '作業者の名前',
  nameLead: '姓を入力してください。完了にした記録に名前が残ります。次回からは入力しなくて大丈夫です。',
  nameLabel: '姓',
  namePlaceholder: '秋田',
  nameError: '名前を入力してください',
  start: 'はじめる',
  cancel: 'やめる',

  // Header
  change: '変更',
  overall: (done: number, total: number) => `全体 ${done}/${total}`,
  blockedRooms: (n: number) => ` ・ブロック ${n}室`,
  endDayButton: '今日の作業を終える',

  // Floors and progress
  floorNav: '階の切り替え',
  floorDone: '完了',
  remaining: (n: number) => `残${n}`,
  doneOf: (total: number) => ` / ${total} 完了`,
  floorFinished: 'この階は完了',
  floorProgress: (floor: string) => `${floor}の進捗`,

  // Room card
  statusDone: '完了',
  statusBlocked: 'ブロック中',
  statusOpen: '未完了',
  allWorkStopped: 'すべての作業を停止',
  workInRoom: (index: number, count: number) => `この部屋の作業 ${index}/${count}`,

  // Grid legend
  legendDone: '■ 完了',
  legendBlocked: '斜線 = ブロック中',
  legendSuite: '色枠 = スイート',

  // Room navigation and actions
  roomNav: '部屋の移動',
  previousRoom: '前の部屋',
  nextRoom: '次の部屋',
  list: (n: number, total: number) => `一覧 ${n}/${total}`,
  close: '閉じる',
  blockThisRoom: 'この部屋をブロック',
  complete: '完了にする',
  undo: '取り消す',
  undoConfirm: 'もう一度押すと取り消し',
  unblock: 'ブロックを解除',
  unblockConfirm: 'もう一度押すと解除',

  // Block sheet
  blockTitle: (room: number) => `${room} をブロックする理由`,
  blockOther: 'その他',
  blockOtherLabel: 'その他の理由',
  blockOtherPlaceholder: '理由を入力',
  blockError: '理由を入力してください',
  blockSubmit: 'ブロックする',

  // Sync status
  syncLocalPractice: '検証用：この端末にだけ保存（本番の記録には残りません）',
  syncLocal: 'この端末にだけ保存しています',
  syncing: '送信中…',
  synced: '保存済み',
  syncWaiting: '電波を待っています。自動で再送します',
  syncRejected: '保存できません。管理者に連絡してください',
  unsent: (n: number) => `（未送信 ${n} 件）`,

  // End of day
  day: formatDay,
  endDayTitle: (day: string) => `${day}の作業を終える`,
  endDayGuide: ['全員の作業が終わってから、', '1人だけ', 'が押してください。押すと、全員の画面が今日の終了画面に変わります。'],
  endDaySubmit: '作業を終える',
  dayNoteLabel: '特記事項（任意）',
  dayNoteTitle: '特記事項',
  dayNotePlaceholder: '例：ホテルの依頼で 3512 の照明が点かない件を確認',
  dayNoteHint: 'お客様の名前は書かないでください。作業報告書に載ります。',
  todayDone: '今日の完了',
  countUnit: '件',
  overallPercent: (percent: number) => `全体（${percent}%）`,
  otherBlocked: (n: number) => `ほかにブロック中 ${n}室`,
  dayEndedTitle: (day: string) => `${day}の作業は終了しました`,
  dayEndedBy: (time: string, by: string) => `${time} ・ ${by} さんが終了`,
  thanks: 'おつかれさまでした',
  reopen: '取り消して作業に戻る',
  reopenConfirm: 'もう一度押すと作業に戻る',
}

export type Messages = typeof ja

const en: Messages = {
  task: { door: 'Door switch bypass', sensor: 'Motion sensor noise fix', np: 'Night panel delay fix' },
  taskShort: { door: 'Door', sensor: 'Sensor', np: 'NP' },
  blockReason: (reason: string) => BLOCK_REASON_EN[reason] ?? reason,

  nameTitle: 'Your name',
  nameLead: 'Enter your name. It is saved with the work you mark as done. You only need to do this once.',
  nameLabel: 'Name',
  namePlaceholder: 'e.g. Smith',
  nameError: 'Please enter your name',
  start: 'Start',
  cancel: 'Cancel',

  change: 'Change',
  overall: (done, total) => `All ${done}/${total}`,
  blockedRooms: (n) => ` · ${n} blocked`,
  endDayButton: 'End today’s work',

  floorNav: 'Floors',
  floorDone: 'Done',
  remaining: (n) => `${n} left`,
  doneOf: (total) => ` / ${total} done`,
  floorFinished: 'Floor finished',
  floorProgress: (floor) => `${floor} progress`,

  statusDone: 'Done',
  statusBlocked: 'Blocked',
  statusOpen: 'Not done',
  allWorkStopped: 'All work stopped',
  workInRoom: (index, count) => `Task ${index} of ${count} in this room`,

  legendDone: '■ Done',
  legendBlocked: 'Hatched = blocked',
  legendSuite: 'Colored border = suite',

  roomNav: 'Rooms',
  previousRoom: 'Previous room',
  nextRoom: 'Next room',
  list: (n, total) => `List ${n}/${total}`,
  close: 'Close',
  blockThisRoom: 'Block this room',
  complete: 'Mark done',
  undo: 'Undo',
  undoConfirm: 'Tap again to undo',
  unblock: 'Unblock',
  unblockConfirm: 'Tap again to unblock',

  blockTitle: (room) => `Why block ${room}?`,
  blockOther: 'Other',
  blockOtherLabel: 'Other reason',
  blockOtherPlaceholder: 'Type the reason',
  blockError: 'Please enter a reason',
  blockSubmit: 'Block',

  syncLocalPractice: 'Practice: saved on this phone only (not in the real records)',
  syncLocal: 'Saved on this phone only',
  syncing: 'Sending…',
  synced: 'Saved',
  syncWaiting: 'Waiting for signal. It will resend by itself',
  syncRejected: 'Cannot save. Please contact the manager',
  unsent: (n) => ` (${n} not sent)`,

  day: (date: string) => {
    const [, month, day] = date.split('-').map(Number)
    return `${WEEKDAYS_EN[new Date(`${date}T00:00:00Z`).getUTCDay()]} ${month}/${day}`
  },
  endDayTitle: (day) => `End work for ${day}`,
  endDayGuide: ['Once everyone has finished, ', 'only one person', ' taps this. Everyone’s screen then shows that the day is over.'],
  endDaySubmit: 'End the day',
  dayNoteLabel: 'Notes (optional)',
  dayNoteTitle: 'Notes',
  dayNotePlaceholder: 'e.g. Checked a light that would not turn on in 3512, as the hotel asked',
  dayNoteHint: 'Do not write guest names. This goes into the daily report.',
  todayDone: 'Done today',
  countUnit: '',
  overallPercent: (percent) => `All (${percent}%)`,
  otherBlocked: (n) => `Also blocked: ${n} room${n === 1 ? '' : 's'}`,
  dayEndedTitle: (day) => `Work for ${day} is over`,
  dayEndedBy: (time, by) => `Ended by ${by} at ${time}`,
  thanks: 'Thank you for your work',
  reopen: 'Undo and go back to work',
  reopenConfirm: 'Tap again to go back to work',
}

export const MESSAGES: Record<Lang, Messages> = { ja, en }

export const LangContext = createContext<Lang>('ja')

/** The screen text in the language this phone chose. */
export function useMessages(): Messages {
  return MESSAGES[useContext(LangContext)]
}
