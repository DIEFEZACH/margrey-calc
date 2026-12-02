import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.jsx'

/*
 * Frena el guardado casual de las fotos: sin clic derecho ("Guardar
 * imagen como…", "Abrir imagen en otra pestaña") y sin arrastrarlas
 * al escritorio. La imagen del kit lleva data-permitir-guardar y sí
 * se puede guardar. No evita capturas de pantalla.
 */
function esImagenProtegida(el) {
  const img = el instanceof Element ? el.closest('img') : null
  return Boolean(img && !img.hasAttribute('data-permitir-guardar'))
}

document.addEventListener('contextmenu', (e) => {
  if (esImagenProtegida(e.target)) e.preventDefault()
})

document.addEventListener('dragstart', (e) => {
  if (esImagenProtegida(e.target)) e.preventDefault()
})

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
