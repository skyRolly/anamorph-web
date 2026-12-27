import { ease, type Frame } from './geometry.ts'

type Pen = CanvasRenderingContext2D

// product-body in the 1024-unit B0 master, including its transparent inset.
const outline = `M342.3,32
  L681.7,32
  C 744.72,32 806.882,35.313 864.135,64.385 906.087,85.687 938.313,117.913 959.615,159.865 988.687,217.118 992,279.28 992,342.3
  L992,681.7
  C 992,744.72 988.687,806.882 959.615,864.135 938.313,906.087 906.087,938.313 864.135,959.615 806.882,988.687 744.72,992 681.7,992
  L342.3,992
  C 279.28,992 217.118,988.687 159.865,959.615 117.913,938.313 85.687,906.087 64.385,864.135 35.313,806.882 32,744.72 32,681.7
  L32,342.3
  C 32,279.28 35.313,217.118 64.385,159.865 85.687,117.913 117.913,85.687 159.865,64.385 217.118,35.313 279.28,32 342.3,32 Z`

function surface(width: number, height: number) {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Cannot prepare the icon.')
  return ctx
}

// Keep all light, including the faint tips, intact. Only the surrounding
// dark field fades into the stage. The inset excludes the actual edge.
export function opticalLayer(image: HTMLImageElement) {
  const body = new Path2D(outline)
  const mask = surface(1024, 1024)
  mask.setTransform(0.95, 0, 0, 0.95, 25.6, 25.6)
  mask.clip(body)
  mask.resetTransform()
  mask.drawImage(image, 0, 0)
  const pixels = mask.getImageData(0, 0, 1024, 1024)
  for (let y = 0; y < 1024; y++) {
    const dy = Math.abs(y - 512)
    const vertical = 1 - ease(395, 451, dy)
    const reach = 108 + 158 * ease(120, 390, dy)
    for (let x = 0; x < 1024; x++) {
      const alpha = 4 * (y * 1024 + x) + 3
      pixels.data[alpha] *= vertical * (1 - ease(reach, 448, Math.abs(x - 512)))
    }
  }
  mask.putImageData(pixels, 0, 0)
  return { body, image: mask.canvas }
}

type Optics = ReturnType<typeof opticalLayer>

function lip(ctx: Pen, path: Path2D, rim: number, body: number) {
  ctx.save()
  ctx.clip(path)
  const field = ctx.createLinearGradient(32, 32, 752, 992)
  field.addColorStop(0, '#0b1826')
  field.addColorStop(1, '#030812')
  ctx.fillStyle = field
  ctx.globalAlpha = body
  ctx.fillRect(0, 0, 1024, 1024)

  const edge = ctx.createLinearGradient(32, 32, 320, 992)
  edge.addColorStop(0, 'rgba(115,134,149,0.55)')
  edge.addColorStop(0.46, 'rgba(56,96,114,0.2)')
  edge.addColorStop(1, 'rgba(75,106,128,0.32)')
  ctx.strokeStyle = edge
  ctx.lineWidth = 1.6
  ctx.globalAlpha = rim
  ctx.stroke(path)
  ctx.restore()
}

function paint(ctx: Pen, { body, image }: Optics, { icon }: Frame) {
  const s = icon.size / 1024
  ctx.save()
  ctx.translate(icon.x - icon.size / 2, icon.y - icon.size / 2)
  ctx.scale(s, s)
  if (icon.lip > 0) lip(ctx, body, icon.lip, icon.body)
  ctx.drawImage(image, 0, 0)
  ctx.restore()
}

// Match the stage sky behind the entire registered frame, then composite
// that frame just once. The outgoing light always stays at full exposure.
export function artwork(ctx: Pen, optics: Optics) {
  let plate: HTMLCanvasElement | undefined
  return (frame: Frame) => {
    if (frame.transfer === 0 || frame.icon.body === 1) return
    if (frame.transfer === 1) {
      paint(ctx, optics, frame)
      return
    }
    const { width, height } = ctx.canvas
    if (!plate) {
      const layer = surface(width, height)
      layer.setTransform(width * 0.68, 0, 0, height * 0.84, width / 2, height * 0.32)
      const sky = layer.createRadialGradient(0, 0, 0, 0, 0, 1)
      sky.addColorStop(0, '#0a1625')
      sky.addColorStop(0.42, '#08111e')
      sky.addColorStop(0.79, '#040a14')
      sky.addColorStop(1, '#030812')
      layer.fillStyle = sky
      layer.fillRect(-1, -1, 2, 2)
      layer.setTransform(ctx.getTransform())
      paint(layer, optics, frame)
      plate = layer.canvas
    }
    ctx.save()
    ctx.resetTransform()
    ctx.globalAlpha = frame.transfer
    ctx.drawImage(plate, 0, 0)
    ctx.restore()
  }
}
