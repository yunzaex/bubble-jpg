import { bubbleFieldConfig } from '../features/bubbles/bubblePhysics'
import type { Bubble } from '../features/bubbles/bubblePhysics'
import type { DiagnosticSession } from '../features/diagnostics/diagnosticSession'
import { bubbleFragmentShader, bubbleVertexShader } from './bubbleShader'

const components = 7

function compile(gl: WebGL2RenderingContext, type: number, source: string) {
  const shader = gl.createShader(type)
  if (!shader) throw new Error('WebGL shader allocation failed')
  gl.shaderSource(shader, source)
  gl.compileShader(shader)
  if (gl.getShaderParameter(shader, gl.COMPILE_STATUS)) return shader
  const message = gl.getShaderInfoLog(shader)
  gl.deleteShader(shader)
  throw new Error(message || 'WebGL shader compilation failed')
}

export class WebGLBubbleRenderer {
  private canvas = document.createElement('canvas')
  private gl: WebGL2RenderingContext
  private resources?: { program: WebGLProgram; buffer: WebGLBuffer; viewport: WebGLUniformLocation | null }
  private instances = new Float32Array((bubbleFieldConfig.maxBubbles + 1) * components)
  private appearances = new WeakMap<Bubble, { epoch: number; radius: number; at: number; width: number; height: number }>()

  constructor(private diagnostics?: DiagnosticSession) {
    const gl = this.canvas.getContext('webgl2', {
      alpha: true, premultipliedAlpha: true, antialias: false, depth: false, stencil: false,
    })
    if (!gl) throw new Error('WebGL2 is unavailable')
    this.gl = gl
    try {
      this.initialize()
    } catch (error) {
      this.dispose()
      throw error
    }
    this.canvas.addEventListener('webglcontextlost', this.onContextLost)
    this.canvas.addEventListener('webglcontextrestored', this.onContextRestored)
  }

  get state() {
    if (this.gl.isContextLost()) return 'context-lost'
    return this.resources ? 'ready' : 'unavailable'
  }

  private onContextLost = (event: Event) => {
    event.preventDefault()
    this.resources = undefined
  }

  private onContextRestored = () => {
    try {
      this.initialize()
    } catch (error) {
      console.warn('WebGL2 bubble renderer could not restore its resources', error)
    }
  }

  private initialize() {
    const gl = this.gl
    const program = gl.createProgram()
    const buffer = gl.createBuffer()
    if (!program || !buffer) {
      gl.deleteProgram(program)
      gl.deleteBuffer(buffer)
      throw new Error('WebGL2 resource allocation failed')
    }
    const shaders: WebGLShader[] = []
    try {
      shaders.push(compile(gl, gl.VERTEX_SHADER, bubbleVertexShader))
      shaders.push(compile(gl, gl.FRAGMENT_SHADER, bubbleFragmentShader))
      for (const shader of shaders) gl.attachShader(program, shader)
      gl.linkProgram(program)
      if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
        throw new Error(gl.getProgramInfoLog(program) || 'WebGL program linking failed')
      }
    } catch (error) {
      gl.deleteBuffer(buffer)
      gl.deleteProgram(program)
      throw error
    } finally {
      for (const shader of shaders) gl.deleteShader(shader)
    }
    gl.useProgram(program)
    const viewport = gl.getUniformLocation(program, 'viewport')
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer)
    gl.bufferData(gl.ARRAY_BUFFER, this.instances.byteLength, gl.DYNAMIC_DRAW)
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, components * 4, 0)
    gl.vertexAttribPointer(1, 4, gl.FLOAT, false, components * 4, 3 * 4)
    for (const attribute of [0, 1]) {
      gl.enableVertexAttribArray(attribute)
      gl.vertexAttribDivisor(attribute, 1)
    }
    gl.enable(gl.BLEND)
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA)
    this.resources = { program, buffer, viewport }
  }

  composite(
    target: CanvasRenderingContext2D,
    width: number,
    height: number,
    floating: readonly Bubble[],
    growing?: Bubble,
  ) {
    const gl = this.gl
    const resources = this.resources
    if (!resources || gl.isContextLost()) return false
    const count = floating.length + Number(Boolean(growing))
    if (!count) return true
    const { width: pixelWidth, height: pixelHeight } = target.canvas
    if (this.canvas.width !== pixelWidth) this.canvas.width = pixelWidth
    if (this.canvas.height !== pixelHeight) this.canvas.height = pixelHeight
    if (gl.drawingBufferWidth !== pixelWidth || gl.drawingBufferHeight !== pixelHeight) return false
    gl.viewport(0, 0, pixelWidth, pixelHeight)
    gl.clear(gl.COLOR_BUFFER_BIT)
    gl.uniform2f(resources.viewport, width, height)
    for (let i = 0; i < count; i++) {
      const bubble = i < floating.length ? floating[i] : growing!
      const start = i * components
      this.instances[start] = bubble.x
      this.instances[start + 1] = bubble.y
      this.instances[start + 2] = bubble.radius
      this.instances[start + 3] = Math.cos(bubble.rotation)
      this.instances[start + 4] = Math.sin(bubble.rotation)
      this.instances[start + 5] = 1 + 0.014 * Math.sin(bubble.age * 2.5 + bubble.phase)
      this.instances[start + 6] = bubble.material
    }
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.instances, 0, count * components)
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, count)
    if (gl.isContextLost()) return false
    target.save()
    try {
      target.resetTransform()
      target.drawImage(this.canvas, 0, 0)
    } catch {
      return false
    } finally {
      target.restore()
    }
    if (this.diagnostics?.recording) this.recordAppearance(this.diagnostics, target.canvas, width, height, floating, growing)
    return true
  }

  private recordAppearance(
    diagnostics: DiagnosticSession, canvas: HTMLCanvasElement, width: number, height: number,
    floating: readonly Bubble[], growing?: Bubble,
  ) {
    const pixelRatio = Math.max(canvas.width / width, canvas.height / height)
    const displayDpr = window.devicePixelRatio || 1
    const epoch = diagnostics.recordingEpoch
    const now = performance.now()
    const count = floating.length + Number(Boolean(growing))
    for (let i = 0; i < count; i++) {
      const bubble = i < floating.length ? floating[i] : growing!
      const previous = this.appearances.get(bubble)
      if (previous?.epoch === epoch && previous.width === canvas.width && previous.height === canvas.height
        && (previous.radius === bubble.radius || now - previous.at < 250)) continue
      this.appearances.set(bubble, { epoch, radius: bubble.radius, at: now, width: canvas.width, height: canvas.height })
      const wobble = this.instances[i * components + 5]
      diagnostics.report('appearance', {
        ...diagnostics.bubbleInfo(bubble), mode: 'sharp', path: 'webgl2-procedural',
        radius: bubble.radius, material: bubble.material, originalMaterial: bubble.material, focus: bubble.focus,
        blurCssPx: 0, appliedBlurPx: 0, textureWidth: null, pixelRatio, displayDpr, canvasWidth: canvas.width,
        canvasHeight: canvas.height, spriteLongSidePx: 2.2 * bubble.radius * Math.max(wobble, 1 / wobble) * pixelRatio,
      })
    }
  }

  dispose() {
    this.canvas.removeEventListener('webglcontextlost', this.onContextLost)
    this.canvas.removeEventListener('webglcontextrestored', this.onContextRestored)
    if (this.resources) {
      this.gl.deleteBuffer(this.resources.buffer)
      this.gl.deleteProgram(this.resources.program)
      this.resources = undefined
    }
    this.gl.getExtension('WEBGL_lose_context')?.loseContext()
  }
}
