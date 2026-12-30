(() => {
  'use strict'

  const roasts = [
    { name: 'Sunset', bag: '#e73320', ink: '#fff3bd' },
    { name: 'Midnight', bag: '#311531', ink: '#ffa5b4' },
  ]
  const palettes = roasts.map(roast => ({ ...roast }))
  const stage = document.querySelector('.dd-stage')
  const image = document.querySelector('.dd-product svg')
  const pouch = image.querySelector('use[href="#bag"]')
  const label = image.querySelector('.dd-roast-name')
  const buttons = document.querySelectorAll('.dd-roasts button')
  const colours = document.querySelectorAll('.dd-colours input')
  let active = 0

  function updatePalette() {
    const { name, bag, ink } = palettes[active]
    stage.dataset.roast = name
    image.setAttribute('aria-label', 'Duskdrop ' + name + ' coffee bag in ' + bag + ' and ' + ink)
    pouch.setAttribute('fill', bag)
    pouch.setAttribute('color', ink)
    label.textContent = name.toUpperCase()
    label.setAttribute('fill', ink)
    buttons.forEach((button, i) => button.setAttribute('aria-pressed', i === active))
    colours.forEach(input => {
      const colour = palettes[active][input.name]
      if (input.value !== colour) input.value = colour
      input.closest('label').querySelector('strong').textContent = colour.toUpperCase()
    })
  }

  buttons.forEach((button, i) => {
    button.addEventListener('click', () => {
      active = i
      updatePalette()
    })
  })
  colours.forEach(input => {
    input.addEventListener('input', () => {
      palettes[active][input.name] = input.value
      updatePalette()
    })
  })
  document.querySelector('.dd-swap').addEventListener('click', () => {
    const palette = palettes[active]
    const bag = palette.bag
    palette.bag = palette.ink
    palette.ink = bag
    updatePalette()
  })
  document.querySelector('.dd-reset').addEventListener('click', () => {
    palettes[active] = { ...roasts[active] }
    updatePalette()
  })
  updatePalette()
})()
