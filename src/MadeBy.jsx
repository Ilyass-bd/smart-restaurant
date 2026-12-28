import config from '../site.config.json'
import './madeby.css'

const text = {
  fr: ['Vous voulez un site comme celui-ci ?', 'Bonjour, j’ai vu le site {site}, je veux un site comme ça.'],
  en: ['Want a site like this one?', 'Hello, I saw the {site} site and I want one like it.'],
  ar: ['تريدون موقعا مثل هذا؟', 'السلام عليكم، رأيت موقع {site} وأريد موقعا مثله.'],
}

export default function MadeBy({ lang }) {
  const { show, name, whatsapp } = config.credit
  if (!show) return null
  const site = config.brand?.name ?? config.name
  const [question, message] = text[lang]
  const href = `https://wa.me/${whatsapp.replace(/\D/g, '')}?text=${encodeURIComponent(message.replace('{site}', typeof site === 'string' ? site : site[lang]))}`
  return <p className="made">{question} <a href={href} target="_blank" rel="noreferrer"><span><bdi>{name}</bdi> · WhatsApp</span></a></p>
}
