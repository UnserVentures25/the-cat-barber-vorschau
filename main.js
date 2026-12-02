(() => {
  const doc = document.documentElement
  doc.classList.add('js')
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v))

  if (window.CAT_BOOKING_URL) {
    document.querySelectorAll('a[data-booking]').forEach((a) => (a.href = window.CAT_BOOKING_URL))
  }

  const folds = document.querySelectorAll('.fold')
  if (calm || !('IntersectionObserver' in window)) {
    folds.forEach((el) => el.classList.add('is-in'))
  } else {
    const io = new IntersectionObserver(
      (es) => es.forEach((e) => e.isIntersecting && (e.target.classList.add('is-in'), io.unobserve(e.target))),
      { threshold: 0.12, rootMargin: '0px 0px -40px 0px' }
    )
    folds.forEach((el) => io.observe(el))
  }

  // Fester Buchen-Knopf am Handy: sichtbar, solange weder der Knopf im Aufmacher noch der Termin-Block zu sehen ist
  const dock = document.querySelector('.dock')
  if (dock && 'IntersectionObserver' in window) {
    const seen = new Set()
    const io = new IntersectionObserver((es) => {
      es.forEach((e) => (e.isIntersecting ? seen.add(e.target) : seen.delete(e.target)))
      dock.classList.toggle('is-up', seen.size === 0)
    })
    document.querySelectorAll('[data-dock-hide]').forEach((el) => io.observe(el))
  }

  // Ausschnitte kippen mit Scrollposition und Zeiger, der Balken klappt hoch
  const tilts = [...document.querySelectorAll('[data-tilt]')]
  const banner = document.querySelector('.banner__big')
  const stage = document.querySelector('.ondark')
  let px = 0
  let py = 0
  let queued = false
  const paint = () => {
    queued = false
    const vh = innerHeight
    for (const el of tilts) {
      const r = el.getBoundingClientRect()
      if (r.bottom < 0 || r.top > vh) continue
      const s = clamp((r.top + r.height / 2) / vh - 0.5, -1, 1)
      const dir = Number(el.dataset.tilt)
      const card = el.firstElementChild
      card.style.setProperty('--ry', `${(dir * s * 14 + px * 7).toFixed(2)}deg`)
      card.style.setProperty('--rx', `${(s * -6 - py * 5).toFixed(2)}deg`)
      card.style.setProperty('--rz', `${(dir * 1.2).toFixed(2)}deg`)
    }
    if (stage) {
      const r = stage.getBoundingClientRect()
      if (r.bottom > 0 && r.top < vh) stage.firstElementChild.style.setProperty('--drift', `${(((r.top + r.height / 2) / vh - 0.5) * -60).toFixed(1)}px`)
    }
    if (banner) {
      const r = banner.getBoundingClientRect()
      if (r.bottom > 0 && r.top < vh) {
        const p = clamp((vh - r.top) / (vh * 0.55), 0, 1)
        banner.style.setProperty('--turn', `${((1 - p) * 50).toFixed(1)}deg`)
      }
    }
  }
  const ask = () => queued || ((queued = true), requestAnimationFrame(paint))
  if (!calm) {
    addEventListener('scroll', ask, { passive: true })
    addEventListener('resize', ask)
    if (matchMedia('(hover: hover)').matches) {
      addEventListener('pointermove', (e) => {
        px = (e.clientX / innerWidth) * 2 - 1
        py = (e.clientY / innerHeight) * 2 - 1
        ask()
      })
    }
    paint()
  }

  // Videos laden erst in Sichtweite und laufen nur, solange sie zu sehen sind
  const vids = document.querySelectorAll('video[data-src]')
  if (!calm && 'IntersectionObserver' in window) {
    const io = new IntersectionObserver(
      (es) =>
        es.forEach((e) => {
          const v = e.target
          if (e.isIntersecting) {
            if (!v.src) v.src = v.dataset.src
            v.play().catch(() => {})
          } else v.pause()
        }),
      { rootMargin: '10% 0px' }
    )
    vids.forEach((v) => io.observe(v))
  }

  // Garage: vier Ansichten des Busses stehen im Halbkreis. Pfeile, Ziehen, Scrollen und ein langsamer
  // Selbstlauf drehen weiter; ohne Bewegung ruht der Bus immer auf einer ganzen Ansicht.
  const garage = document.querySelector('.garage')
  if (garage) {
    const views = [...garage.querySelectorAll('.garage__view')]
    const n = views.length
    const label = document.querySelector('.garage__side b')
    const num = document.querySelector('.garage__count')
    const wrapN = (v) => ((v % n) + n) % n
    let step = 0
    let drag = 0
    let pos = 0
    let on = -1
    let touched = -1e9
    let visible = true
    let downX = null
    let lastScroll = scrollY
    let scrollOff = 0
    const show = (k) => {
      if (k === on) return
      views[on]?.classList.remove('is-on')
      views[(on = k)].classList.add('is-on')
      label.textContent = views[k].dataset.side
      num.textContent = `${String(k + 1).padStart(2, '0')} / ${String(n).padStart(2, '0')}`
    }
    const place = () => {
      const near = Math.round(pos)
      views.forEach((el, i) => {
        let d = i - pos
        d -= Math.round(d / n) * n
        const a = Math.abs(d)
        // wie eine Kamera, die um den Bus geht: die alte Ansicht schwenkt weg, die neue kommt aus der Tiefe
        el.style.transform = `translate3d(${(-d * 14).toFixed(2)}%,0,${(-a * 220).toFixed(1)}px) rotateY(${(d * 18).toFixed(2)}deg) scale(${(1.04 + a * 0.1).toFixed(3)})`
        el.style.opacity = clamp(1 - a * 1.15, 0, 1).toFixed(3)
        el.style.zIndex = String(10 - Math.round(a * 3))
      })
      show(wrapN(near))
    }
    if (calm) {
      place()
      document.querySelectorAll('[data-turn]').forEach((b) =>
        b.addEventListener('click', () => ((pos = step += Number(b.dataset.turn)), place()))
      )
    } else {
      const tick = (t) => {
        requestAnimationFrame(tick)
        if (!visible) return
        if (downX === null && t - touched > 4200) (step += 1), (touched = t - 400)
        const want = step + drag + scrollOff
        const aim = downX === null && t - touched > 160 ? Math.round(want) : want
        pos += (aim - pos) * (downX === null ? 0.06 : 0.3)
        place()
      }
      const poke = () => (touched = performance.now())
      document.querySelectorAll('[data-turn]').forEach((b) =>
        b.addEventListener('click', () => ((step = Math.round(step + drag + scrollOff) + Number(b.dataset.turn)), (drag = scrollOff = 0), poke()))
      )
      garage.addEventListener('pointerdown', (e) => {
        downX = e.clientX
        garage.setPointerCapture(e.pointerId)
        garage.classList.add('is-drag')
        poke()
      })
      garage.addEventListener('pointermove', (e) => {
        if (downX === null) return
        drag = -(e.clientX - downX) / (garage.clientWidth * 0.55)
        poke()
      })
      const up = () => {
        if (downX === null) return
        step = Math.round(step + drag + scrollOff)
        drag = scrollOff = 0
        downX = null
        garage.classList.remove('is-drag')
        poke()
      }
      garage.addEventListener('pointerup', up)
      garage.addEventListener('pointercancel', up)
      addEventListener(
        'scroll',
        () => {
          const y = scrollY
          if (visible) (scrollOff += (y - lastScroll) / (innerHeight * 0.45)), poke()
          lastScroll = y
        },
        { passive: true }
      )
      if ('IntersectionObserver' in window) new IntersectionObserver(([e]) => (visible = e.isIntersecting)).observe(garage)
      place()
      requestAnimationFrame(tick)
    }
  }

  // Innenraum: die Stationen stehen hintereinander in der Tiefe, Scrollen bewegt die Kamera hindurch.
  // Nur die Station vor der Kamera und ihre Nachbarn laden und spielen ihr Video.
  const tour = document.querySelector('.tour')
  if (tour) {
    const rooms = [...tour.querySelectorAll('.tour__room')]
    const clips = rooms.map((r) => r.querySelector('video'))
    const load = (v) => v.src || (v.src = v.dataset.tour)
    if (calm || !('IntersectionObserver' in window)) {
      clips.forEach((v) => (load(v), (v.controls = true)))
    } else {
      doc.classList.add('tour-3d')
      const D = 1000
      let live = false
      let cur = -1
      const walk = () => {
        if (!live) return
        requestAnimationFrame(walk)
        const r = tour.getBoundingClientRect()
        const p = clamp(-r.top / (r.height - innerHeight), 0, 1)
        tour.classList.toggle('is-walking', p > 0.05)
        // an jeder Station bremst die Kamera ab, dazwischen geht sie zuegig
        const u = p * (rooms.length - 0.7) - 0.3
        const k = Math.floor(u)
        const cam = (u < 0 ? u : k + 0.5 - 0.5 * Math.cos(Math.PI * (u - k))) * D
        const wide = innerWidth >= 760
        let near = 0
        let best = Infinity
        rooms.forEach((room, i) => {
          const z = cam - i * D
          const a = Math.abs(z)
          if (a < best) (best = a), (near = i)
          const far = clamp(a / D, 0, 1)
          const side = i % 2 ? -1 : 1
          const x = side * far * (wide ? 34 : 22)
          const ry = -side * far * 26
          const past = z > 0 ? z / (D * 0.45) : 0
          room.style.transform = `translate3d(${x.toFixed(2)}vw,0,${z.toFixed(1)}px) rotateY(${ry.toFixed(2)}deg)`
          room.style.opacity = clamp(z > 0 ? 1 - past : 1 + z / (D * 3.2), 0, 1).toFixed(3)
          room.style.visibility = z > D * 0.45 || z < -D * 3.4 ? 'hidden' : 'visible'
          room.lastElementChild.style.opacity = clamp(1 - a / (D * 0.38), 0, 1).toFixed(3)
        })
        if (near !== cur) {
          cur = near
          clips.forEach((v, i) => {
            if (Math.abs(i - near) <= 1) load(v)
            if (i === near) v.play().catch(() => {})
            else v.pause()
          })
        }
      }
      new IntersectionObserver(
        ([e]) => {
          live = e.isIntersecting
          if (live) requestAnimationFrame(walk)
          else clips.forEach((v) => v.pause()), (cur = -1)
        },
        { rootMargin: '30% 0px' }
      ).observe(tour)
    }
  }

  // Bilderflug: nur mit WebGL und ohne "Bewegung reduzieren"; three.js wird erst kurz vor dem Abschnitt geladen
  const flight = document.querySelector('.flight')
  const hasGL = () => {
    try {
      const c = document.createElement('canvas')
      return !!(window.WebGL2RenderingContext && c.getContext('webgl2'))
    } catch {
      return false
    }
  }
  if (flight && !calm && 'IntersectionObserver' in window && hasGL()) {
    const off = () => doc.classList.remove('has-flight')
    doc.classList.add('has-flight')
    document.querySelectorAll('a[href="#bilder"]').forEach((l) => (l.hash = '#flug'))
    const small = innerWidth < 760
    const size = (src) => (small ? src.replace('-760', '-420').replace('-900', '-480') : src)
    const pick = (img) => ({ src: size(img.getAttribute('src')), aspect: img.width / img.height, alt: img.alt })
    const wall = [...document.querySelectorAll('.wall__card img')].map(pick)
    const extra = [...document.querySelectorAll('.clip__photo img')].map(pick)
    const items = [...wall.slice(0, 4), extra[0], ...wall.slice(4, 8), extra[1], ...wall.slice(8)].filter(Boolean)
    const count = flight.querySelector('.flight__count')
    const text = flight.querySelector('.flight__text')
    const pad = (v) => String(v).padStart(2, '0')
    const io = new IntersectionObserver(
      (es) => {
        if (!es[0].isIntersecting) return
        io.disconnect()
        import('./flight.js')
          .then((m) => {
            const ok = m.start(flight.querySelector('canvas'), items, {
              progress: () => {
                const r = flight.getBoundingClientRect()
                return -r.top / (r.height - innerHeight)
              },
              onProgress: (p) => flight.classList.toggle('is-flying', p > 0.07),
              onIndex: (i) => {
                count.textContent = i < 0 ? '' : `${pad(i + 1)} / ${pad(items.length)}`
                text.textContent = i < 0 ? '' : items[i].alt
              },
              onFail: off,
            })
            if (!ok) off()
          })
          .catch(off)
      },
      { rootMargin: '150% 0px' }
    )
    io.observe(flight)
  }

  // Die Katze. Ihre Zielposition haengt nur an der Scrollposition; sie laeuft ihr weich hinterher,
  // die Beine bewegen sich mit der zurueckgelegten Strecke.
  const cat = document.querySelector('.cat')
  const title = document.querySelector('.mast__title')
  if (cat && title && !calm) {
    doc.classList.add('cat-on')
    const flip = cat.querySelector('.cat__flip')
    const body = cat.querySelector('.cat__body')
    const legs = [...cat.querySelectorAll('.cat__leg')].sort((a, b) => a.dataset.leg - b.dataset.leg)
    const tail = cat.querySelector('.cat__tail')
    const dockEl = document.querySelector('.dock')
    const JUMP = 260
    let w = 96
    let h = 60
    let cx = null
    let cy = 0
    let phase = 0
    let face = 1
    let air = 0
    let lastY = scrollY
    let dir = 1
    let run = false
    const measure = () => {
      w = clamp(innerWidth * 0.12, 84, 170)
      h = (w * 134) / 220
      cat.style.setProperty('--cat', `${w}px`)
    }
    const aim = () => {
      const y = scrollY
      const r = title.getBoundingClientRect()
      const walkA = clamp(r.bottom + y - 58, 200, 360)
      const minY = 58 - h * 0.3
      const ground = innerHeight - (dockEl && dockEl.classList.contains('is-up') && innerWidth < 760 ? dockEl.offsetHeight : 0) - h * 0.985
      const x0 = r.left + r.width * 0.04
      const x1 = r.left + r.width * 0.96 - w
      // auf den Buchstaben stehen: Oberkante der Grossbuchstaben
      const top = Math.max(minY, r.top + r.height * 0.1 - h * 0.985)
      if (y <= walkA) return { x: lerp(x0, x1, y / walkA), y: top, air: 0, want: 1 }
      const t = (y - walkA) / JUMP
      const span = Math.max(1, innerWidth - w - 24)
      if (t < 1) {
        const startY = Math.max(minY, r.top + (y - walkA) + r.height * 0.1 - h * 0.985)
        const landX = Math.min(span, x1 + w * 0.9)
        return { x: lerp(x1, landX, t), y: lerp(startY, ground, t * t) - Math.sin(Math.PI * t) * 46 * (1 - t), air: Math.sin(Math.PI * t), want: 1 }
      }
      const landX = Math.min(span, x1 + w * 0.9)
      const d = (y - walkA - JUMP) * 0.55
      const far = span - landX
      const m = (d + far) % (2 * span)
      const fwd = d < far || m > span
      const x = d < far ? landX + d : m < span ? span - m : m - span
      return { x: 12 + x, y: ground, air: 0, want: fwd ? 1 : -1 }
    }
    const lerp = (a, b, t) => a + (b - a) * t
    const step = () => {
      const g = aim()
      if (cx === null) (cx = g.x), (cy = g.y)
      const dx = g.x - cx
      const dy = g.y - cy
      cx += dx * 0.22
      cy += dy * 0.3
      air += (g.air - air) * 0.3
      const moved = Math.abs(dx * 0.22)
      phase += moved * 0.16
      if (moved > 0.15) face = g.want * dir
      cat.style.transform = `translate3d(${cx.toFixed(1)}px,${cy.toFixed(1)}px,0)`
      flip.style.transform = `scaleX(${face})`
      body.style.transform = `translateY(${(Math.sin(phase * 2) * 1.6 * (1 - air)).toFixed(2)}px) rotate(${(air * 16).toFixed(1)}deg)`
      tail.style.transform = `rotate(${(Math.sin(phase * 0.5) * 7 - air * 18).toFixed(1)}deg)`
      legs.forEach((leg, i) => {
        const swing = Math.sin(phase + (i % 2 ? Math.PI : 0) + (i > 1 ? Math.PI / 2 : 0)) * 24 * (1 - air)
        const tuck = air * (i > 1 ? 48 : -52)
        leg.style.transformOrigin = `${leg.dataset.x}px ${leg.dataset.y}px`
        leg.style.transform = `rotate(${(swing + tuck).toFixed(1)}deg)`
        const shin = leg.lastElementChild
        const ph = phase + (i % 2 ? Math.PI : 0) + (i > 1 ? Math.PI / 2 : 0)
        shin.style.transformOrigin = `${shin.dataset.x}px ${shin.dataset.y}px`
        shin.style.transform = `rotate(${(Math.max(0, -Math.cos(ph)) * 40 * (1 - air) + air * (i > 1 ? -30 : 44)).toFixed(1)}deg)`
      })
      run = Math.abs(dx) > 0.3 || Math.abs(dy) > 0.3 || Math.abs(g.air - air) > 0.01
      if (run) requestAnimationFrame(step)
    }
    const wake = () => {
      const y = scrollY
      if (y !== lastY) dir = y > lastY ? 1 : -1
      lastY = y
      if (!run) (run = true), requestAnimationFrame(step)
    }
    measure()
    addEventListener('scroll', wake, { passive: true })
    addEventListener('resize', () => (measure(), (cx = null), wake()))
    document.fonts?.ready.then(() => ((cx = null), wake()))
    wake()
  }

  // Bilderwand: Karten stehen wie auf einer gebogenen Wand, die mittlere bekommt Farbe
  const track = document.querySelector('.wall__track')
  if (track) {
    const cards = [...track.children]
    const count = document.querySelector('.wall__count')
    let busy = false
    let on = -1
    const bend = () => {
      busy = false
      const r = track.getBoundingClientRect()
      const span = Math.min(r.width, 900)
      let near = 0
      let best = Infinity
      cards.forEach((el, i) => {
        const d = (el.offsetLeft - track.scrollLeft + el.offsetWidth / 2 - r.width / 2) / span
        const c = clamp(d, -1.3, 1.3)
        const a = Math.abs(c)
        if (a < best) {
          best = a
          near = i
        }
        if (!calm) {
          el.style.transform = `rotateY(${(-c * 34).toFixed(2)}deg) translateZ(${(-a * a * 240).toFixed(1)}px)`
          el.firstElementChild.style.transform = `translate3d(${(c * -8).toFixed(2)}%,0,0) scale(1.18)`
        }
      })
      if (near !== on) {
        cards[on]?.classList.remove('is-on')
        cards[(on = near)].classList.add('is-on')
        if (count) count.textContent = `${String(near + 1).padStart(2, '0')} / ${String(cards.length).padStart(2, '0')}`
      }
    }
    const askBend = () => busy || ((busy = true), requestAnimationFrame(bend))
    track.addEventListener('scroll', askBend, { passive: true })
    addEventListener('resize', askBend)
    document.querySelectorAll('[data-wall]').forEach((b) =>
      b.addEventListener('click', () => {
        const next = cards[clamp(on + Number(b.dataset.wall), 0, cards.length - 1)]
        track.scrollTo({ left: next.offsetLeft + next.offsetWidth / 2 - track.clientWidth / 2, behavior: calm ? 'auto' : 'smooth' })
      })
    )
    bend()
  }
})()
