import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { App } from './shell/App'
import './styles.css'

const root = document.getElementById('root')
if (!root) throw new Error('Missing workspace root')
createRoot(root).render(<StrictMode><App /></StrictMode>)
