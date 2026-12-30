(() => {
  'use strict'

  const days = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']
  const sample = [[0, 1, 3], [1, 2], [0, 1, 2, 3], [0, 3], [0, 2, 3], [0, 1], [0]]
  const chart = document.querySelectorAll('.lw-chart button')
  const habits = document.querySelectorAll('.lw-list button')
  const total = document.querySelector('.lw-body h2 span')
  const title = document.querySelector('.lw-body section:last-child h2')
  const status = document.querySelector('.lw-stat [role="status"]')
  let day
  let week

  function render() {
    const count = week[day].size
    const weeklyTotal = week.reduce((sum, list) => sum + list.size, 0)
    title.textContent = days[day]
    total.textContent = weeklyTotal + ' wins'
    chart.forEach((button, i) => {
      const done = week[i].size
      button.setAttribute('aria-pressed', i === day)
      button.setAttribute('aria-label', days[i] + ', ' + done + ' of ' + habits.length + ' complete')
      button.firstElementChild.textContent = done
      button.querySelector('.lw-bar span').style.height = (done / habits.length * 100) + '%'
    })
    habits.forEach((button, i) => button.setAttribute('aria-pressed', week[day].has(i)))
    status.querySelector('strong').textContent = count + ' of ' + habits.length
    status.querySelector('span').textContent = 'Habits complete on ' + days[day]
  }

  function reset() {
    day = 5
    week = sample.map(list => new Set(list))
    render()
  }

  chart.forEach((button, i) => button.addEventListener('click', () => {
    day = i
    render()
  }))
  habits.forEach((button, i) => button.addEventListener('click', () => {
    const done = week[day]
    if (done.has(i)) done.delete(i)
    else done.add(i)
    render()
  }))
  document.querySelector('.lw-reset').addEventListener('click', reset)
  reset()
})()
