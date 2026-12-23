import config from '../site.config.json'
import { categoryTone } from './tones.js'

// A line of the figures is a dish id, or 'tacos-L' for a composed tacos.
const find = (key) => config.items.find((i) => i.id === key)
export const dishName = (key, lang) => (key.startsWith('tacos-') ? `Tacos ${key.slice(6)}` : find(key)?.name[lang] ?? key)
export const dishTone = (key) => categoryTone[key.startsWith('tacos-') ? 'tacos' : find(key)?.category]
