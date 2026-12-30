(() => {
  'use strict'

  const booked = [
    'A2 A3 B5 B6 C4 D1 D7 E4 E5 F8 F9',
    'A4 A5 A6 B2 B8 C2 C3 C4 D1 D2 D8 D9 E6 E9 E10 F2 F3 F6 F7',
    'A1 B9 B10 C1 C2 D3 D4 D5 D6 E2 F4 F5 F6 F7 F10',
  ].map(seats => new Set(seats.split(' ')))
  const find = selector => document.querySelector(selector)
  const times = document.querySelectorAll('.sp-times button')
  const template = find('#sp-seat')
  const rows = Array.from(document.querySelectorAll('.sp-row:not(.sp-numbers)'))
  const columns = Array.from(document.querySelectorAll('.sp-numbers span')).slice(1)
  const dialog = find('.sp-pass')
  const preview = find('.sp-ticket .sp-action')
  const clear = find('.sp-clear')
  let show
  let choices
  let cursor

  function updateTicket() {
    const time = times[show].textContent.trim()
    const selected = choices[show]
    const summary = selected.size + (selected.size === 1 ? ' ticket' : ' tickets')
    const total = '₹' + (180 * selected.size).toLocaleString('en-IN')
    const names = []
    for (const seat of seats) {
      const id = seat.dataset.seat
      if (selected.has(id)) names.push(id)
      seat.setAttribute('aria-pressed', selected.has(id))
    }
    find('.sp-ticket .sp-pair strong:last-child').textContent = time
    find('.sp-ticket .sp-selection').textContent = names.join(', ') || 'Choose a seat'
    find('.sp-ticket .sp-price span').textContent = summary + ' × ₹180'
    find('.sp-ticket .sp-price strong').textContent = total
    find('.sp-pass p').textContent = 'Friday, 12 Jun · ' + time + ' · Screen 2'
    find('.sp-pass .sp-selection').textContent = names.join(', ')
    find('.sp-pass .sp-price span').textContent = summary
    find('.sp-pass .sp-price strong').textContent = total
    preview.disabled = clear.disabled = !selected.size
  }

  // The whole grid has one tab stop. Arrow keys skip seats that are booked.
  function move(event, row, column) {
    const dx = Number(event.key === 'ArrowRight') - Number(event.key === 'ArrowLeft')
    const dy = Number(event.key === 'ArrowDown') - Number(event.key === 'ArrowUp')
    if (!dx && !dy) return
    event.preventDefault()
    let target
    do {
      row += dy
      column += dx
      target = grid[row]?.[column]
      if (!target) return
    } while (target.disabled)
    target.focus()
  }

  function setCursor(seat) {
    if (cursor) cursor.tabIndex = -1
    cursor = seat
    cursor.tabIndex = 0
  }

  const grid = rows.map((row, y) => columns.map((column, x) => {
    const id = row.firstElementChild.textContent.trim() + column.textContent.trim()
    const seat = template.content.firstElementChild.cloneNode(true)
    seat.dataset.seat = id
    seat.addEventListener('focus', () => setCursor(seat))
    seat.addEventListener('keydown', event => move(event, y, x))
    seat.addEventListener('click', () => {
      const selection = choices[show]
      if (selection.has(id)) selection.delete(id)
      else selection.add(id)
      updateTicket()
    })
    row.append(seat)
    return seat
  }))
  const seats = grid.flat()

  function switchShow(index) {
    show = index
    times.forEach((button, i) => button.setAttribute('aria-pressed', show === i))
    for (const seat of seats) {
      const id = seat.dataset.seat
      seat.disabled = booked[show].has(id)
      seat.title = id + (seat.disabled ? ' booked' : '')
      seat.setAttribute('aria-label', 'Seat ' + id + (seat.disabled ? ', booked' : ''))
    }
    setCursor(seats.find(seat => choices[show].has(seat.dataset.seat)) || find('[data-seat="C5"]'))
    updateTicket()
  }

  function reset() {
    choices = [new Set(), new Set(['D5', 'D6']), new Set()]
    switchShow(1)
  }

  times.forEach((button, i) => button.addEventListener('click', () => switchShow(i)))
  find('.sp-reset').addEventListener('click', reset)
  clear.addEventListener('click', () => {
    choices[show].clear()
    updateTicket()
  })
  preview.addEventListener('click', () => dialog.showModal())
  find('.sp-pass .sp-action').addEventListener('click', () => dialog.close())
  reset()
})()
