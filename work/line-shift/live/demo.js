(() => {
  'use strict'

  const central = { name: 'Central Station', minute: 0, x: 158, y: 333 }
  const trains = [
    {
      line: 3, platform: 1, wait: 3, color: '#cecfff',
      path: 'M158 333L238 253H339Q354 253 365 242L491 116',
      stops: [
        central,
        { name: 'Arts Quarter', minute: 4, x: 238, y: 253 },
        { name: 'River Road', minute: 7, x: 414, y: 193 },
        { name: 'West End', minute: 12, x: 491, y: 116 },
      ],
    },
    {
      line: 5, platform: 2, wait: 9, color: '#ffac82',
      path: 'M158 333V233Q158 217 170 205L266 109Q278 97 296 97H385',
      stops: [
        central,
        { name: 'Union Hall', minute: 3, x: 158, y: 244 },
        { name: 'The Gardens', minute: 7, x: 205, y: 170 },
        { name: 'Park Street', minute: 10, x: 298, y: 97 },
        { name: 'Green Park', minute: 15, x: 385, y: 97 },
      ],
    },
    {
      line: 8, platform: 4, wait: 14, color: '#7bdecd',
      path: 'M158 333H313Q333 333 347 319L411 255Q423 243 443 243H552',
      stops: [
        central,
        { name: 'Mill Lane', minute: 3, x: 271, y: 333 },
        { name: 'Dock Street', minute: 6, x: 383, y: 283 },
        { name: 'East Quay', minute: 9, x: 552, y: 243 },
      ],
    },
  ]

  const find = selector => document.querySelector(selector)
  const shell = find('.ls-shell')
  const select = find('.ls-fields select')
  const buttons = document.querySelectorAll('.ls-train')
  const action = find('.ls-summary .ls-cta')
  const tripTitle = find('h1[data-screen="trip"]')
  const dots = find('.ls-map-stops')
  const marker = dots.firstElementChild
  const stops = find('.ls-stops')
  let train
  let destination
  let current

  // Timetable minutes are measured from the sample's start at 9:41 AM.
  function time(minutes) {
    const t = 9 * 60 + 41 + minutes
    return Math.floor(t / 60) + ':' + String(t % 60).padStart(2, '0')
  }

  function position(circle, stop) {
    circle.setAttribute('cx', stop.x)
    circle.setAttribute('cy', stop.y)
  }

  function updateJourney() {
    const here = train.stops[current ?? 0]
    const next = train.stops[(current ?? 0) + 1]
    const finished = here === destination
    const arrival = time(train.wait + destination.minute)
    Array.from(stops.children).forEach((stop, i) => {
      if (i === current) stop.setAttribute('aria-current', 'step')
      else stop.removeAttribute('aria-current')
    })
    document.querySelectorAll('.ls-current').forEach(circle => position(circle, here))
    find('.ls-map svg').setAttribute('aria-label', 'Route from Central Station to ' + destination.name + '. Current stop ' + here.name)
    find('.ls-duration strong').textContent = finished ? 'Arrived' : (destination.minute - here.minute) + ' min'
    find('.ls-duration span').textContent = (finished ? 'At ' : 'Arrive ') + arrival + ' AM'

    if (current === null) {
      find('.ls-itinerary b').textContent = 'Line ' + train.line + ' · ' + destination.name
      find('.ls-itinerary small').textContent = (train.stops.length - 1) + ' stops · Platform ' + train.platform + ' · Depart ' + time(train.wait)
      action.textContent = 'Start trip'
    } else {
      find('.ls-itinerary b').textContent = here.name
      find('.ls-itinerary small').textContent = finished ? 'Trip complete' : 'Next stop · ' + next.name + ' at ' + time(train.wait + next.minute)
      action.textContent = finished ? 'Plan another trip' : 'Next stop'
    }
  }

  function chooseRoute(index) {
    train = trains[index]
    destination = train.stops[train.stops.length - 1]
    current = null
    select.value = index
    buttons.forEach((button, i) => button.setAttribute('aria-pressed', i === index))
    tripTitle.textContent = destination.name
    find('.ls-service span:last-child').textContent = 'Line ' + train.line + ' · Platform ' + train.platform
    find('.ls-service .ls-badge').style.background = train.color
    find('.ls-itinerary .ls-badge').style.background = train.color
    document.querySelectorAll('.ls-track path').forEach(path => path.setAttribute('d', train.path))
    find('.ls-destination').setAttribute('transform', 'translate(' + destination.x + ' ' + destination.y + ')')
    find('.ls-destination text').textContent = destination.name
    dots.replaceChildren()
    stops.replaceChildren()
    train.stops.forEach(stop => {
      const dot = marker.cloneNode()
      position(dot, stop)
      dots.append(dot)

      const li = document.createElement('li')
      const arrival = document.createElement('span')
      arrival.textContent = time(train.wait + stop.minute)
      li.append(stop.name, arrival)
      stops.append(li)
    })
    updateJourney()
  }

  function changePage(showTrip) {
    shell.dataset.route = showTrip
    current = null
    updateJourney()
    requestAnimationFrame(() => {
      const title = showTrip ? tripTitle : find('h1[data-screen="plan"]')
      title.focus({ preventScroll: true })
      if (shell.getBoundingClientRect().top < -8) shell.scrollIntoView({ block: 'start' })
    })
  }

  select.addEventListener('change', () => chooseRoute(Number(select.value)))
  buttons.forEach((button, i) => button.addEventListener('click', () => {
    chooseRoute(i)
    changePage(true)
  }))
  find('.ls-planner .ls-cta').addEventListener('click', () => changePage(true))
  find('.ls-return').addEventListener('click', () => changePage(false))
  action.addEventListener('click', () => {
    if (current === train.stops.length - 1) {
      changePage(false)
      return
    }
    shell.dataset.route = true
    current = current === null ? 0 : current + 1
    updateJourney()
  })
  chooseRoute(0)
})()
