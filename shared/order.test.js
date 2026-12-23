import test from 'node:test'
import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import config from '../site.config.json' with { type: 'json' }
import { checkOrder, isOpen, totals, unitPrice } from './order.js'
import { strings } from '../src/i18n.js'

const tacos = { tacos: { size: 'L', meats: ['chicken', 'kefta'], sauces: ['algerian'], extras: ['cheese'] }, qty: 1 }

test('tacos price is the size plus the extras', () => {
  assert.equal(unitPrice(config, tacos), 43)
})

test('tacos choices respect the size and the sauce limit', () => {
  const bad = (change) => unitPrice(config, { tacos: { ...tacos.tacos, ...change } })
  assert.equal(bad({ size: 'M' }), null)
  assert.equal(bad({ meats: [] }), null)
  assert.equal(bad({ meats: ['chicken', 'chicken'] }), null)
  assert.equal(bad({ sauces: ['algerian', 'white', 'bbq'] }), null)
  assert.equal(bad({ extras: ['gold'] }), null)
})

test('delivery costs a fee under the free amount only', () => {
  assert.equal(totals(config, [{ id: 'chicken', qty: 1 }], 'delivery').total, 38)
  assert.equal(totals(config, [{ id: 'chicken', qty: 4 }], 'delivery').fee, 0)
  assert.equal(totals(config, [{ id: 'chicken', qty: 1 }], 'pickup').fee, 0)
})

test('each way of getting the food asks for its own details', () => {
  const lines = [{ id: 'fries', qty: 1 }]
  assert.deepEqual(checkOrder(config, { lines, mode: 'delivery' }).errors, ['name', 'phone', 'address'])
  assert.deepEqual(checkOrder(config, { lines, mode: 'pickup', name: 'Sara', phone: '06 00 00 00 00' }).errors, undefined)
  assert.deepEqual(checkOrder(config, { lines, mode: 'table', table: 99 }).errors, ['table'])
  assert.equal(checkOrder(config, { lines, mode: 'table', table: 3 }).order.total, 12)
})

test('a price or field sent by the phone is ignored', () => {
  const { order } = checkOrder(config, { lines: [{ id: 'double', qty: 2, price: 1 }], mode: 'table', table: 1, total: 1 })
  assert.equal(order.total, 84)
  assert.equal(order.lines[0].price, 42)
})

test('wrong quantities and unknown dishes are refused', () => {
  for (const line of [{ id: 'fries', qty: 0 }, { id: 'fries', qty: 21 }, { id: 'fries', qty: 1.5 }, { id: 'none', qty: 1 }]) {
    assert.deepEqual(checkOrder(config, { lines: [line], mode: 'table', table: 1 }).errors, ['lines'])
  }
})

test('opening hours that pass midnight (Morocco is UTC+1)', () => {
  const at = (utc) => isOpen(config.hours, new Date(`2026-12-23T${utc}:00Z`))
  assert.equal(at('07:59'), false) // 08:59
  assert.equal(at('08:00'), true) // 09:00
  assert.equal(at('00:30'), true) // 01:30
  assert.equal(at('01:00'), false) // 02:00
})

test('every dish has a photo and all three languages', () => {
  for (const item of config.items) {
    assert.ok(existsSync(new URL(`../public/photos/${item.photo}`, import.meta.url)), item.id)
    assert.ok(config.categories.includes(item.category), item.id)
    for (const lang of ['fr', 'en', 'ar']) assert.ok(item.name[lang] && item.info[lang], `${item.id} ${lang}`)
  }
})

test('the three languages have the same texts', () => {
  const keys = (l) => Object.keys(strings[l]).sort()
  assert.deepEqual(keys('en'), keys('fr'))
  assert.deepEqual(keys('ar'), keys('fr'))
})

test('the colours keep text readable (WCAG AA)', () => {
  const lum = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)).reduce((s, c, i) => s + c * [0.2126, 0.7152, 0.0722][i], 0)
  const ratio = (a, b) => (Math.max(lum(a), lum(b)) + 0.05) / (Math.min(lum(a), lum(b)) + 0.05)
  for (const c of [config.colors, config.colorsLight]) {
    for (const [fg, bg] of [['ink', 'bg'], ['ink', 'card'], ['muted', 'bg'], ['muted', 'card'], ['accentInk', 'accent'], ['price', 'card'], ['open', 'bg'], ['closed', 'bg'], ['closed', 'card']]) {
      assert.ok(ratio(c[fg], c[bg]) >= 4.5, `${fg} on ${bg} is ${ratio(c[fg], c[bg]).toFixed(2)}`)
    }
    for (const end of ['banner', 'bannerEnd']) assert.ok(ratio(c.bannerInk, c[end]) >= 4.5, `text on ${end} is ${ratio(c.bannerInk, c[end]).toFixed(2)}`)
    // The four extra colours: readable as fills, and visible as shapes on a card.
    for (const tone of ['c1', 'c2', 'c3', 'c4']) {
      assert.ok(ratio(c.onFill, c[tone]) >= 4.5, `text on ${tone} is ${ratio(c.onFill, c[tone]).toFixed(2)}`)
      assert.ok(ratio(c[tone], c.card) >= 3, `${tone} on card is ${ratio(c[tone], c.card).toFixed(2)}`)
    }
  }
})
