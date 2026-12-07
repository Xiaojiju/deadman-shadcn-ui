/**
 * 轻量烟花绽放（开心模式）。
 * 使用全屏 canvas，不依赖第三方库。
 */

type Particle = {
  x: number
  y: number
  vx: number
  vy: number
  life: number
  maxLife: number
  color: string
  size: number
  gravity: number
}

const COLORS = [
  '#ff6b6b',
  '#feca57',
  '#48dbfb',
  '#ff9ff3',
  '#1dd1a1',
  '#54a0ff',
  '#5f27cd',
  '#f368e0',
  '#ff9f43',
  '#00d2d3',
]

let canvas: HTMLCanvasElement | null = null
let ctx: CanvasRenderingContext2D | null = null
let particles: Particle[] = []
let rafId = 0
let lastBurstAt = 0

function ensureCanvas() {
  if (canvas && ctx) return
  canvas = document.createElement('canvas')
  canvas.setAttribute('aria-hidden', 'true')
  canvas.dataset.fireworksLayer = '1'
  Object.assign(canvas.style, {
    position: 'fixed',
    inset: '0',
    width: '100%',
    height: '100%',
    pointerEvents: 'none',
    zIndex: '2147483000',
  })
  document.body.appendChild(canvas)
  ctx = canvas.getContext('2d')
  resize()
  window.addEventListener('resize', resize)
}

function resize() {
  if (!canvas) return
  const dpr = Math.min(window.devicePixelRatio || 1, 2)
  canvas.width = Math.floor(window.innerWidth * dpr)
  canvas.height = Math.floor(window.innerHeight * dpr)
  canvas.style.width = `${window.innerWidth}px`
  canvas.style.height = `${window.innerHeight}px`
  ctx?.setTransform(dpr, 0, 0, dpr, 0, 0)
}

function tick() {
  if (!ctx || !canvas) {
    rafId = 0
    return
  }
  ctx.clearRect(0, 0, window.innerWidth, window.innerHeight)
  particles = particles.filter((p) => p.life > 0)
  for (const p of particles) {
    p.life -= 1
    p.vy += p.gravity
    p.x += p.vx
    p.y += p.vy
    p.vx *= 0.985
    p.vy *= 0.985
    const alpha = Math.max(0, p.life / p.maxLife)
    ctx.globalAlpha = alpha
    ctx.fillStyle = p.color
    ctx.beginPath()
    ctx.arc(p.x, p.y, p.size * (0.6 + alpha * 0.4), 0, Math.PI * 2)
    ctx.fill()
  }
  ctx.globalAlpha = 1
  if (particles.length > 0) {
    rafId = requestAnimationFrame(tick)
  } else {
    rafId = 0
    ctx.clearRect(0, 0, window.innerWidth, window.innerHeight)
  }
}

function spawnBurst(x: number, y: number, count: number) {
  for (let i = 0; i < count; i += 1) {
    const angle = (Math.PI * 2 * i) / count + Math.random() * 0.4
    const speed = 2.2 + Math.random() * 5.5
    const maxLife = 32 + Math.floor(Math.random() * 28)
    particles.push({
      x,
      y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed - 1.2,
      life: maxLife,
      maxLife,
      color: COLORS[Math.floor(Math.random() * COLORS.length)]!,
      size: 1.6 + Math.random() * 2.4,
      gravity: 0.06 + Math.random() * 0.05,
    })
  }
}

/**
 * 在指定屏幕坐标绽放烟花。
 *
 * @param x 视口 X
 * @param y 视口 Y
 * @param force 忽略节流强制绽放（如开启开心模式时的庆祝）
 */
export function burstFireworks(x: number, y: number, force = false) {
  const now = performance.now()
  if (!force && now - lastBurstAt < 90) return
  lastBurstAt = now
  ensureCanvas()
  spawnBurst(x, y, 28 + Math.floor(Math.random() * 16))
  // 轻微二次爆点，更像烟花
  if (Math.random() > 0.35) {
    spawnBurst(
      x + (Math.random() - 0.5) * 40,
      y + (Math.random() - 0.5) * 40,
      12 + Math.floor(Math.random() * 10)
    )
  }
  if (!rafId) {
    rafId = requestAnimationFrame(tick)
  }
}

/** 卸载烟花层（一般无需调用；测试或 teardown 时可用）。 */
export function disposeFireworks() {
  if (rafId) cancelAnimationFrame(rafId)
  rafId = 0
  particles = []
  window.removeEventListener('resize', resize)
  canvas?.remove()
  canvas = null
  ctx = null
}
