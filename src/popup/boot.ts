// Chrome shows the popup bubble only once the document's `load` event fires,
// and until the bubble is shown the popup's renderer runs at background
// priority. Defer importing the app until `load` fires so the bubble opens
// immediately at its final size and theme background, and the UI evaluates at
// foreground priority.
const loadPopup = () => {
  void import('./popup')
}

if (document.readyState === 'complete') {
  loadPopup()
} else {
  window.addEventListener('load', loadPopup, { once: true })
}
