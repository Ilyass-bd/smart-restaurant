import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource-variable/rubik'
import './styles.css'
import App from './App.jsx'
import { applyTheme, startTheme } from './theme.js'

// Set the colours before the first paint.
applyTheme(startTheme())

createRoot(document.getElementById('root')).render(<StrictMode><App /></StrictMode>)
