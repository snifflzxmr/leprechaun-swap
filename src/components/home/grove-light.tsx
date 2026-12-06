'use client'

import { useEffect, useRef } from 'react'

type Spark = {
  x: number
  y: number
  r: number
  vx: number
  vy: number
  a: number
  tw: number
  coin: boolean
}

// Coins and sparks behind the hero. The loop pauses offscreen, when the tab is
// hidden, and entirely when the visitor prefers reduced motion.
export function GroveLight() {
  const canvasRef = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const canvas = canvasRef.current
    const stage = canvas?.closest('.stage')
    if (!canvas || !(stage instanceof HTMLElement)) return

    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)')
    if (reduce.matches) return

    const ctx = canvas.getContext('2d', { alpha: true })
    if (!ctx) return

    const fine = window.matchMedia('(hover: hover) and (pointer: fine)').matches
    const mobile = window.matchMedia('(max-width: 767px)').matches
    const count = mobile ? 10 : 26

    let sparks: Spark[] = []
    let width = 1
    let height = 1
    let dpr = 1
    let running = false
    let visible = false
    let raf = 0
    let frame = 0
    let color = sparkColor()

    const spawn = (anywhere: boolean): Spark => ({
      x: Math.random(),
      y: anywhere ? Math.random() : 1.04,
      r: Math.random() < 0.2 ? 2.1 + Math.random() * 1.8 : 0.55 + Math.random() * 1.15,
      vx: (Math.random() - 0.5) * 0.00032,
      vy: -(0.00012 + Math.random() * 0.00038),
      a: 0.4 + Math.random() * 0.5,
      tw: Math.random() * Math.PI * 2,
      coin: Math.random() < 0.2
    })

    const resize = () => {
      const rect = canvas.getBoundingClientRect()
      dpr = Math.min(window.devicePixelRatio || 1, mobile ? 1.25 : 1.5)
      width = Math.max(1, rect.width)
      height = Math.max(1, rect.height)
      canvas.width = Math.round(width * dpr)
      canvas.height = Math.round(height * dpr)
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    }

    const draw = () => {
      if (!running) return
      raf = requestAnimationFrame(draw)
      frame += 1
      if (frame % 48 === 0) color = sparkColor()

      ctx.clearRect(0, 0, width, height)
      for (const spark of sparks) {
        spark.x += spark.vx
        spark.y += spark.vy
        spark.tw += 0.018
        if (spark.y < -0.06 || spark.x < -0.08 || spark.x > 1.08) Object.assign(spark, spawn(false))

        const alpha = spark.a * (0.62 + 0.38 * Math.sin(spark.tw))
        const x = spark.x * width
        const y = spark.y * height
        ctx.globalAlpha = alpha
        ctx.fillStyle = color
        ctx.beginPath()
        if (spark.coin) {
          ctx.ellipse(x, y, spark.r * 2.1, spark.r * 1.35, 0.45, 0, Math.PI * 2)
          ctx.fill()
          ctx.globalAlpha = alpha * 0.85
          ctx.strokeStyle = color
          ctx.lineWidth = 0.7
          ctx.stroke()
        } else {
          ctx.arc(x, y, spark.r, 0, Math.PI * 2)
          ctx.fill()
        }
      }
      ctx.globalAlpha = 1
    }

    const start = () => {
      if (running || !visible || document.hidden || reduce.matches) return
      running = true
      raf = requestAnimationFrame(draw)
    }
    const stop = () => {
      running = false
      cancelAnimationFrame(raf)
    }

    resize()
    sparks = Array.from({ length: count }, () => spawn(true))

    const resizeObserver = new ResizeObserver(resize)
    resizeObserver.observe(canvas)

    let armed = false
    const arm = () => {
      if (armed || !visible) return
      armed = true
      const go = () => start()
      if ('requestIdleCallback' in window) window.requestIdleCallback(go, { timeout: 1200 })
      else globalThis.setTimeout(go, 700)
    }

    const intersection = new IntersectionObserver(
      entries => {
        visible = entries.some(entry => entry.isIntersecting)
        if (visible) arm()
        else stop()
      },
      { threshold: 0.04 }
    )
    intersection.observe(stage)

    const onVisibility = () => {
      if (document.hidden) stop()
      else start()
    }
    document.addEventListener('visibilitychange', onVisibility)

    let pointerFrame = 0
    const onPointer = (event: PointerEvent) => {
      if (!visible || pointerFrame) return
      pointerFrame = requestAnimationFrame(() => {
        pointerFrame = 0
        const rect = stage.getBoundingClientRect()
        if (!rect.width || !rect.height) return
        const px = (event.clientX - rect.left) / rect.width * 2 - 1
        const py = (event.clientY - rect.top) / rect.height * 2 - 1
        stage.style.setProperty('--px', px.toFixed(3))
        stage.style.setProperty('--py', py.toFixed(3))
      })
    }
    if (fine) stage.addEventListener('pointermove', onPointer, { passive: true })

    let scrollFrame = 0
    const onScroll = () => {
      if (scrollFrame) return
      scrollFrame = requestAnimationFrame(() => {
        scrollFrame = 0
        const rect = stage.getBoundingClientRect()
        const sy = Math.max(0, Math.min(1, -rect.top / Math.max(rect.height, 1)))
        stage.style.setProperty('--sy', sy.toFixed(3))
      })
    }
    window.addEventListener('scroll', onScroll, { passive: true })

    const onReduce = () => {
      if (reduce.matches) stop()
      else start()
    }
    reduce.addEventListener('change', onReduce)

    return () => {
      stop()
      resizeObserver.disconnect()
      intersection.disconnect()
      document.removeEventListener('visibilitychange', onVisibility)
      stage.removeEventListener('pointermove', onPointer)
      window.removeEventListener('scroll', onScroll)
      reduce.removeEventListener('change', onReduce)
      cancelAnimationFrame(pointerFrame)
      cancelAnimationFrame(scrollFrame)
    }
  }, [])

  return (
    <div className="grove" aria-hidden="true">
      <div className="drift drift-a">
        <div className="aurora aurora-a" />
      </div>
      <div className="drift drift-b">
        <div className="aurora aurora-b" />
      </div>
      <div className="drift drift-c">
        <div className="aurora aurora-c" />
      </div>
      <div className="pot-glow" />
      <canvas ref={canvasRef} className="grove-canvas" />
    </div>
  )
}

function sparkColor() {
  const value = getComputedStyle(document.documentElement).getPropertyValue('--spark').trim()
  return value || '#e8c56a'
}
