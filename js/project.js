// Shared by all five project pages. The native dialog handles Escape,
// focus containment and returning focus to the button that opened it.
(() => {
  const viewer = document.querySelector('.case-visual dialog')
  const openButton = document.querySelector('.case-expand')
  const closeButton = viewer.querySelector('.case-cta')

  openButton.addEventListener('click', () => viewer.showModal())
  closeButton.addEventListener('click', () => viewer.close())
  viewer.addEventListener('click', event => {
    if (event.target === viewer) viewer.close()
  })
})()
