// Customer messages, working hours and leave: the rules, used by the server and the screens.
import { businessDay, cleanPhone } from './order.js'

const day = 86_400_000
const text = (value, max) => String(value ?? '').trim().slice(0, max)

export const noteKinds = ['complaint', 'suggestion']
export const leaveKinds = ['leave', 'sick', 'absent']

/** A customer's message. Name and phone are optional. */
export function checkNote(body) {
  const errors = []
  const message = text(body?.message, 500)
  const phone = cleanPhone(body?.phone)
  if (!noteKinds.includes(body?.kind)) errors.push('kind')
  if (message.length < 5) errors.push('message')
  if (phone && !/^(\+212|0)[5-7]\d{8}$/.test(phone)) errors.push('phone')
  return errors.length ? { errors } : { note: { kind: body.kind, message, name: text(body.name, 60), phone } }
}

export function wallClock(time) {
  return new Intl.DateTimeFormat('en-GB', { timeZone: 'Africa/Casablanca', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(time)
}

/** A working day changes at 05:00, so preparing before opening counts for the same day. */
export const shiftDay = (time) => businessDay({ open: '05:00' }, time)

/** The moment a Moroccan clock shows `hhmm` during the working day `date`. */
export function atTime(date, hhmm) {
  const guess = Date.parse(`${date}T${hhmm}:00Z`)
  const [h, m] = wallClock(guess).split(':').map(Number)
  let ahead = h * 60 + m - ((guess / 60_000) % 1440)
  if (ahead < -720) ahead += 1440
  if (ahead > 720) ahead -= 1440
  return guess - ahead * 60_000 + (hhmm < '05:00' ? day : 0)
}

/** Someone who never tapped "leave" is not counted as still working the next day. */
const forgotten = (shift, now) => !shift.out && now - shift.in > 18 * 3_600_000

export function shiftState(shift, now) {
  if (!shift || forgotten(shift, now)) return 'off'
  if (shift.out) return 'left'
  return shift.breaks.some((b) => !b.end) ? 'break' : 'in'
}

export const clockActions = { off: ['in'], in: ['break', 'out'], break: ['back'], left: ['in'] }

/** The shift after a tap, or null if that tap is not possible now. */
export function tap(shift, action, now) {
  const state = shiftState(shift, now)
  if (!clockActions[state].includes(action)) return null
  if (state === 'off') return { in: now, out: null, breaks: [] }
  // Coming back after leaving: the time away is a break.
  if (state === 'left') return { ...shift, out: null, breaks: [...shift.breaks, { start: shift.out, end: now }] }
  if (action === 'out') return { ...shift, out: now }
  if (action === 'break') return { ...shift, breaks: [...shift.breaks, { start: now, end: null }] }
  return { ...shift, breaks: shift.breaks.map((b) => (b.end ? b : { ...b, end: now })) }
}

/** Minutes worked and minutes of break. */
export function duration(shift, now) {
  if (forgotten(shift, now)) return { worked: 0, pause: 0, forgot: true }
  const end = shift.out ?? now
  const pause = shift.breaks.reduce((sum, b) => sum + ((b.end ?? end) - b.start), 0)
  return { worked: Math.max(0, Math.round((end - shift.in - pause) / 60_000)), pause: Math.round(pause / 60_000), forgot: false }
}

export const isDate = (value) => /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(value))

/** A period of leave: two real dates in order, two months at most. */
export const checkPeriod = (from, to) => isDate(from) && isDate(to) && from <= to && Date.parse(to) - Date.parse(from) <= 60 * day

function daysInMonth(from, to, month) {
  let count = 0
  for (let at = Date.parse(from); at <= Date.parse(to); at += day) if (new Date(at).toISOString().startsWith(month)) count++
  return count
}

/** One line per person for a month (YYYY-MM). Only accepted leave counts. */
export function monthReport(names, shifts, leaves, month, now) {
  return [...new Set([...names, ...shifts.map((s) => s.member), ...leaves.map((l) => l.member)])].map((name) => {
    const worked = shifts.filter((s) => s.member === name && s.date.startsWith(month)).map((s) => duration(s, now))
    const off = (kind) => leaves.filter((l) => l.member === name && l.kind === kind && l.status === 'accepted')
      .reduce((sum, l) => sum + daysInMonth(l.from, l.to, month), 0)
    return {
      name,
      days: worked.filter((w) => !w.forgot).length,
      worked: worked.reduce((sum, w) => sum + w.worked, 0),
      pause: worked.reduce((sum, w) => sum + w.pause, 0),
      leave: off('leave'),
      sick: off('sick'),
      absent: off('absent'),
    }
  })
}

export const asHours = (minutes) => `${Math.floor(minutes / 60)} h ${String(minutes % 60).padStart(2, '0')}`
