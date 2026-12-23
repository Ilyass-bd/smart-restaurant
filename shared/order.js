// Order rules, used by the website and by the server. The server never trusts a price from the phone.

export const statuses = ['new', 'preparing', 'ready', 'done', 'cancelled']
export const maxQty = 20

const toMinutes = (t) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3))

/** Is the snack open at this moment, in Morocco? Closing may be after midnight. */
export function isOpen(hours, date = new Date()) {
  const time = new Intl.DateTimeFormat('en-GB', { timeZone: 'Africa/Casablanca', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(date)
  const [now, open, close] = [time, hours.open, hours.close].map(toMinutes)
  return close > open ? now >= open && now < close : now >= open || now < close
}

const unique = (list) => Array.isArray(list) && new Set(list).size === list.length
const known = (ids, options) => ids.every((id) => options.some((o) => o.id === id))

/** Price of one unit of a line, or null if the line is not on the menu. */
export function unitPrice(config, line) {
  if (line?.tacos) {
    const { size, meats, sauces, extras } = line.tacos
    const menu = config.tacos
    const chosen = menu.sizes.find((s) => s.id === size)
    if (!chosen || !unique(meats) || !unique(sauces) || !unique(extras)) return null
    if (meats.length < 1 || meats.length > chosen.meats || sauces.length > menu.maxSauces) return null
    if (!known(meats, menu.meats) || !known(sauces, menu.sauces) || !known(extras, menu.extras)) return null
    return chosen.price + extras.reduce((sum, id) => sum + menu.extras.find((e) => e.id === id).price, 0)
  }
  return config.items.find((i) => i.id === line?.id)?.price ?? null
}

export function totals(config, lines, mode) {
  const subtotal = lines.reduce((sum, l) => sum + unitPrice(config, l) * l.qty, 0)
  const fee = mode === 'delivery' && subtotal < config.delivery.freeFrom ? config.delivery.fee : 0
  return { subtotal, fee, total: subtotal + fee }
}

export const cleanPhone = (phone) => String(phone ?? '').replace(/[\s.-]/g, '')
const text = (value, max) => String(value ?? '').trim().slice(0, max)

/** Returns { errors } naming the wrong fields, or { order } ready to be saved. */
export function checkOrder(config, body) {
  const errors = []
  const lines = Array.isArray(body?.lines) ? body.lines : []
  const linesOk = lines.length > 0 && lines.length <= 30 &&
    lines.every((l) => Number.isInteger(l?.qty) && l.qty >= 1 && l.qty <= maxQty && unitPrice(config, l) !== null)
  if (!linesOk) errors.push('lines')

  const mode = body?.mode
  if (!['delivery', 'pickup', 'table'].includes(mode)) errors.push('mode')
  const name = text(body?.name, 60)
  const phone = cleanPhone(body?.phone)
  const address = text(body?.address, 200)
  const table = Number(body?.table)
  if (mode === 'table') {
    if (!Number.isInteger(table) || table < 1 || table > config.tables) errors.push('table')
  } else {
    if (name.length < 2) errors.push('name')
    if (!/^(\+212|0)[5-7]\d{8}$/.test(phone)) errors.push('phone')
    if (mode === 'delivery' && address.length < 5) errors.push('address')
  }
  if (errors.length) return { errors }

  // Keep only the fields we know.
  const clean = lines.map((l) => ({
    ...(l.tacos ? { tacos: { size: l.tacos.size, meats: l.tacos.meats, sauces: l.tacos.sauces, extras: l.tacos.extras } } : { id: l.id }),
    qty: l.qty,
    price: unitPrice(config, l),
  }))
  const who = mode === 'table' ? { table } : { name, phone, ...(mode === 'delivery' && { address }) }
  return { order: { mode, ...who, note: text(body.note, 200), lines: clean, ...totals(config, lines, mode) } }
}

export const jobs = ['cook', 'counter', 'delivery']

/** The team as the owner typed it, or null if something is wrong. */
export function checkTeam(list) {
  if (!Array.isArray(list) || list.length > 30) return null
  const team = list.map((m) => ({ name: text(m?.name, 40), job: m?.job, working: m?.working }))
  const ok = team.every((m) => m.name.length >= 2 && jobs.includes(m.job) && typeof m.working === 'boolean')
  return ok && new Set(team.map((m) => m.name.toLowerCase())).size === team.length ? team : null
}

/** Everything the owner can mark as sold out. */
export const sellable = (config) => [...config.items.map((i) => i.id), 'tacos']

export const lineKey = (line) => (line.tacos ? `tacos-${line.tacos.size}` : line.id)

/** The date of the working day: before opening time, it is still the day before. */
export function businessDay(hours, time) {
  const shifted = new Date(time - toMinutes(hours.open) * 60_000)
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Casablanca' }).format(shifted)
}

/** A readable description of a line in the chosen language. */
export function lineText(config, line, lang) {
  if (!line.tacos) return config.items.find((i) => i.id === line.id)?.name[lang] ?? line.id
  const names = (ids, options) => ids.map((id) => options.find((o) => o.id === id)?.name[lang] ?? id)
  const { size, meats, sauces, extras } = line.tacos
  const menu = config.tacos
  return `Tacos ${size}: ${[...names(meats, menu.meats), ...names(sauces, menu.sauces), ...names(extras, menu.extras)].join(', ')}`
}
