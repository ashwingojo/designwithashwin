(() => {
  'use strict'

  const days = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']
  const plans = [
    ['Set weekly priorities', 'Sketch the homepage', 'Take a walk'],
    ['Check mobile spacing', 'Write button labels', 'Review colour contrast', 'Water the plants'],
    ['Collect references', 'Draw the icon set', 'Test the prototype', 'Organise design files', 'Read a chapter'],
    ['Review the wireframes', 'Design empty states', 'Take a screen break', 'Share feedback'],
    ['Update the design system', 'Check the tablet layout', 'Prepare handoff notes', 'Plan next week', 'Back up files'],
    ['Visit the market', 'Try a new recipe', 'Sketch outdoors'],
    ['Walk in the park', 'Read a chapter'],
  ]

  const now = new Date()
  const today = (now.getDay() + 6) % 7
  const dates = days.map((_, i) => {
    const date = new Date(now.getFullYear(), now.getMonth(), now.getDate() + i - today)
    return date.toLocaleDateString('en-GB', { month: 'short', day: 'numeric' })
  })
  const find = selector => document.querySelector(selector)
  const chart = document.querySelectorAll('.orb-chart button')
  const list = find('.orb-list ul')
  const taskTemplate = find('#orb-task')
  const form = find('.orb-list form')
  const input = form.querySelector('input')
  const add = form.querySelector('button')
  const reset = find('.orb-start-over')
  const confirmation = find('.orb-reset')
  const restore = find('.orb-restore')
  const countDone = tasks => tasks.filter(task => task.done).length
  let day
  let week

  function showConfirmation(open) {
    reset.hidden = open
    confirmation.hidden = !open
  }

  function updateSummary() {
    const tasks = week[day]
    const done = countDone(tasks)
    const next = tasks.find(task => !task.done)
    const percent = tasks.length ? Math.round(100 * done / tasks.length) : 0
    const most = Math.max(1, ...week.map(items => items.length))
    chart.forEach((button, index) => {
      const items = week[index]
      const finished = countDone(items)
      button.setAttribute('aria-pressed', day === index)
      button.setAttribute('aria-label', days[index] + ', ' + finished + ' of ' + items.length + ' tasks completed')
      button.querySelector('.orb-tower span').style.height = (100 * items.length / most) + '%'
      button.querySelector('.orb-tower i').style.height = (100 * finished / (items.length || 1)) + '%'
    })
    find('.orb-day-summary p').textContent = done + ' of ' + tasks.length + ' tasks complete'
    find('.orb-ring b').textContent = percent + '%'
    find('.orb-ring circle:last-child').setAttribute('stroke-dasharray', percent + ' 100')
    find('.orb-next .orb-kicker').textContent = next ? 'Up next' : 'All clear'
    find('.orb-next strong').textContent = next ? next.text : done ? 'Everything is done for the day.' : 'Add a task to get started.'
    showConfirmation(false)
  }

  // Keep each task's checkbox in the document while its chart updates.
  function taskRow(task) {
    const row = taskTemplate.content.firstElementChild.cloneNode(true)
    const checkbox = row.querySelector('input')
    const remove = row.querySelector('button')
    row.querySelector('span').textContent = task.text
    checkbox.checked = task.done
    checkbox.addEventListener('change', () => {
      task.done = checkbox.checked
      updateSummary()
    })
    remove.setAttribute('aria-label', 'Remove ' + task.text)
    remove.addEventListener('click', () => {
      week[day] = week[day].filter(item => item !== task)
      const next = row.nextElementSibling || row.previousElementSibling
      row.remove()
      updateSummary()
      if (next) next.querySelector('button').focus()
      else input.focus()
    })
    return row
  }

  function selectDay(index) {
    day = index
    find('.orb-day-summary .orb-kicker').textContent = (today === day ? 'Today · ' : '') + dates[day]
    find('.orb-day-summary h2').textContent = days[day]
    input.setAttribute('aria-label', 'New task for ' + days[day])
    list.replaceChildren(...week[day].map(taskRow))
    updateSummary()
  }

  function resetWeek() {
    const completed = [2, 3, 3, 1, 2, 1, 0]
    week = plans.map((names, index) => {
      const done = index === today ? Math.floor(names.length / 2) : completed[index]
      return names.map((text, i) => ({ text, done: i < done }))
    })
    input.value = ''
    add.disabled = true
    selectDay(today)
  }

  reset.addEventListener('click', () => {
    showConfirmation(true)
    restore.focus()
  })
  restore.addEventListener('click', () => {
    resetWeek()
    reset.focus()
  })
  find('.orb-cancel').addEventListener('click', () => {
    showConfirmation(false)
    reset.focus()
  })
  chart.forEach((button, i) => button.addEventListener('click', () => selectDay(i)))
  input.addEventListener('input', () => {
    add.disabled = !input.value.trim()
  })
  form.addEventListener('submit', event => {
    event.preventDefault()
    const text = input.value.trim()
    if (!text) return
    const task = { text, done: false }
    week[day].push(task)
    list.append(taskRow(task))
    input.value = ''
    add.disabled = true
    updateSummary()
    input.focus()
  })

  find('.orb-week-title span').textContent = dates[0] + ' – ' + dates[6]
  resetWeek()
})()
