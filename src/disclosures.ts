// Keep summary's native activation (including Space and Enter). Only defer
// the close until its content has finished contracting.
export function disclosures(reduced: MediaQueryList, canPlay: boolean) {
  const button = document.querySelector<HTMLButtonElement>('#expand')!
  const rows = [...document.querySelectorAll<HTMLDetailsElement>('.measure > details')]
  const demo = document.getElementById('demo')!
  const visible = (row: HTMLDetailsElement) => row.open && !row.classList.contains('closing')
  const label = () => { button.textContent = rows.every(visible) ? 'Collapse all' : 'Expand all' }

  function enhance(row: HTMLDetailsElement) {
    const summary = row.querySelector('summary')!
    const panel = summary.nextElementSibling as HTMLElement
    const content = panel.firstElementChild!
    let effect: Animation | undefined
    let observer: ResizeObserver | undefined

    function finish(open: boolean) {
      observer?.disconnect()
      effect?.cancel()
      effect = undefined
      row.open = open
      row.classList.remove('closing')
      panel.inert = false
      panel.style.overflow = ''
      label()
    }

    function change(open: boolean) {
      if (reduced.matches || !panel.animate) return finish(open)
      const height = row.open ? panel.getBoundingClientRect().height : 0
      const opacity = row.open ? Number(getComputedStyle(panel).opacity) : 0
      observer?.disconnect()
      effect?.cancel()
      row.open = true
      row.classList.toggle('closing', !open)
      panel.inert = !open
      panel.style.overflow = 'clip'
      const target = open ? content.getBoundingClientRect().height : 0
      const animation = panel.animate([
        { height: height + 'px', opacity },
        { height: target + 'px', opacity: open ? 1 : 0 },
      ], { duration: 250, easing: 'cubic-bezier(.23,.68,.28,1)', fill: 'both' })
      effect = animation
      animation.onfinish = () => { if (effect === animation) finish(open) }
      if (open && 'ResizeObserver' in window) {
        observer = new ResizeObserver(() => {
          // A lazy demo can change the target height mid-transition. Restart
          // outside the observer delivery so WebKit can finish its layout.
          if (Math.abs(content.getBoundingClientRect().height - target) > 1) {
            requestAnimationFrame(() => { if (effect === animation) change(true) })
          }
        })
        observer.observe(content)
      }
      label()
    }
    summary.addEventListener('click', event => {
      event.preventDefault()
      change(!visible(row))
    })
    reduced.addEventListener('change', () => { if (effect) finish(visible(row)) })
    row.addEventListener('toggle', label)
    if (canPlay && row === demo.nextElementSibling) {
      const link = document.querySelector<HTMLAnchorElement>('a[href="#demo"]')!
      link.hidden = false
      summary.querySelector<HTMLElement>('.demo-tag')!.hidden = false
      // Open before native fragment navigation measures the target. The click
      // also covers following the same link again after closing the row.
      link.addEventListener('click', event => {
        if (event.button || event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return
        finish(true)
      })
      const follow = () => {
        if (location.hash !== link.hash || visible(row)) return
        finish(true)
        demo.scrollIntoView()
      }
      window.addEventListener('hashchange', follow)
      follow()
    }
    return (open: boolean) => { if (open !== visible(row)) change(open) }
  }

  const setRows = rows.map(enhance)
  button.addEventListener('click', () => {
    const open = !rows.every(visible)
    setRows.forEach(set => set(open))
  })
  label()
  button.hidden = false
}
