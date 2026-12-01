import type { FilterParameters } from '../features/filters/filterPresets'
import { filterFragmentShader, filterVertexShader } from './postprocessShader'

type Resources = {
  buffer: WebGLBuffer
  texture: WebGLTexture
  program: WebGLProgram
  grade: WebGLUniformLocation | null
  tone: WebGLUniformLocation | null
  grain: WebGLUniformLocation | null
}

export class Postprocess {
  private gpuCanvas = document.createElement('canvas')
  private gl = this.gpuCanvas.getContext('webgl', {
    alpha: false, antialias: false, depth: false, stencil: false,
  })
  private resources?: Resources
  private textureWidth = 0
  private textureHeight = 0
  private noiseTile?: HTMLCanvasElement
  private noisePattern?: CanvasPattern | null
  private noiseDpr = 0

  constructor() {
    this.initialize()
    this.gpuCanvas.addEventListener('webglcontextlost', this.contextLost)
    this.gpuCanvas.addEventListener('webglcontextrestored', this.initialize)
  }

  private contextLost = (event: Event) => {
    event.preventDefault()
    this.resources = undefined
    this.textureWidth = this.textureHeight = 0
  }

  private initialize = () => {
    const gl = this.gl
    if (!gl) return
    const program = gl.createProgram()
    const buffer = gl.createBuffer()
    const texture = gl.createTexture()
    const shaders: WebGLShader[] = []
    try {
      if (!program || !buffer || !texture) throw new Error('Unable to allocate filter resources')
      for (const [type, source] of [[gl.VERTEX_SHADER, filterVertexShader], [gl.FRAGMENT_SHADER, filterFragmentShader]] as const) {
        const shader = gl.createShader(type)
        if (!shader) throw new Error('Unable to allocate filter shader')
        shaders.push(shader)
        gl.shaderSource(shader, source)
        gl.compileShader(shader)
        if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader) ?? 'Filter shader compilation failed')
        gl.attachShader(program, shader)
      }
      gl.linkProgram(program)
      if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program) ?? 'Filter shader linking failed')
      gl.useProgram(program)
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer)
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW)
      const position = gl.getAttribLocation(program, 'position')
      gl.enableVertexAttribArray(position)
      gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0)
      gl.bindTexture(gl.TEXTURE_2D, texture)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
      gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE)
      this.resources = {
        program, buffer, texture, grade: gl.getUniformLocation(program, 'colorGrade'),
        tone: gl.getUniformLocation(program, 'tone'), grain: gl.getUniformLocation(program, 'grain'),
      }
    } catch (error) {
      gl.deleteProgram(program)
      gl.deleteBuffer(buffer)
      gl.deleteTexture(texture)
      console.warn('GPU postprocessing unavailable', error)
    } finally {
      for (const shader of shaders) gl.deleteShader(shader)
    }
  }

  draw(source: HTMLCanvasElement, target: CanvasRenderingContext2D, values: FilterParameters, sx: number, sy: number) {
    target.resetTransform()
    try {
      if (this.renderGpu(source, values, sx, sy)) {
        target.drawImage(this.gpuCanvas, 0, 0)
        return 'GPU'
      }
    } catch {
      // Keep the current frame visible if the browser rejects the GPU transfer.
    }
    this.renderCanvas(source, target, values, sx)
    return 'Canvas 2D approximation'
  }

  private renderGpu(source: HTMLCanvasElement, values: FilterParameters, sx: number, sy: number) {
    const { gl, resources } = this
    if (!gl || !resources || gl.isContextLost()) return false
    const { width, height } = source
    if (this.gpuCanvas.width !== width) this.gpuCanvas.width = width
    if (this.gpuCanvas.height !== height) this.gpuCanvas.height = height
    if (gl.drawingBufferWidth !== width || gl.drawingBufferHeight !== height) return false
    if (this.textureWidth !== width || this.textureHeight !== height) {
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, width, height, 0, gl.RGBA, gl.UNSIGNED_BYTE, null)
      if (gl.getError() !== gl.NO_ERROR) return false
      this.textureWidth = width
      this.textureHeight = height
    }
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, source)
    gl.viewport(0, 0, width, height)
    gl.uniform4f(resources.grade, values.exposure, values.contrast, values.saturation, values.temperature)
    gl.uniform4f(resources.tone, values.blackPoint, values.highlights, values.curve, values.vignette)
    gl.uniform3f(resources.grain, values.grain, sx, sy)
    gl.drawArrays(gl.TRIANGLES, 0, 3)
    return !gl.isContextLost()
  }

  private renderCanvas(source: HTMLCanvasElement, target: CanvasRenderingContext2D, values: FilterParameters, dpr: number) {
    const { width, height } = source
    const brightness = 2 ** (values.exposure / 2.2)
    target.save()
    if (typeof target.filter === 'string') {
      target.filter = `brightness(${brightness}) contrast(${values.contrast}) saturate(${values.saturation})`
      target.drawImage(source, 0, 0)
      target.filter = 'none'
    } else {
      target.drawImage(source, 0, 0)
      target.globalCompositeOperation = brightness > 1 ? 'screen' : 'multiply'
      target.globalAlpha = Math.abs(1 - brightness)
      target.fillStyle = brightness > 1 ? '#fff' : '#000'
      target.fillRect(0, 0, width, height)
      target.globalCompositeOperation = 'saturation'
      target.globalAlpha = Math.max(0, 1 - values.saturation)
      target.fillStyle = '#808080'
      target.fillRect(0, 0, width, height)
    }
    target.globalCompositeOperation = 'soft-light'
    target.globalAlpha = Math.abs(values.temperature) * 0.45
    target.fillStyle = values.temperature < 0 ? '#86b9f4' : '#f5b879'
    target.fillRect(0, 0, width, height)

    const lift = values.blackPoint + values.highlights * 0.14 - values.curve * 0.08
    target.globalCompositeOperation = lift >= 0 ? 'screen' : 'multiply'
    target.globalAlpha = Math.abs(lift)
    target.fillStyle = lift >= 0 ? '#fff' : '#000'
    target.fillRect(0, 0, width, height)
    if (values.vignette > 0) {
      target.save()
      target.scale(width, height)
      target.globalCompositeOperation = 'source-over'
      target.globalAlpha = values.vignette
      const edge = target.createRadialGradient(0.5, 0.5, 0.24, 0.5, 0.5, 0.70)
      edge.addColorStop(0, 'transparent')
      edge.addColorStop(1, '#000')
      target.fillStyle = edge
      target.fillRect(0, 0, 1, 1)
      target.restore()
    }
    if (values.grain > 0) {
      const pattern = this.canvasNoise(target, dpr)
      if (pattern) {
        target.globalCompositeOperation = 'soft-light'
        target.globalAlpha = values.grain * 0.16
        target.fillStyle = pattern
        target.fillRect(0, 0, width, height)
      }
    }
    target.restore()
  }

  private canvasNoise(target: CanvasRenderingContext2D, dpr: number) {
    if (this.noisePattern && this.noiseDpr === dpr) return this.noisePattern
    if (!this.noiseTile) {
      const tile = document.createElement('canvas')
      tile.width = tile.height = 128
      const ctx = tile.getContext('2d')
      if (!ctx) return null
      const data = ctx.createImageData(tile.width, tile.height)
      let seed = 73
      for (let i = 0; i < data.data.length; i += 4) {
        seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
        const shade = 72 + (seed >>> 25)
        data.data[i] = data.data[i + 1] = data.data[i + 2] = shade
        data.data[i + 3] = 255
      }
      ctx.putImageData(data, 0, 0)
      this.noiseTile = tile
    }
    this.noisePattern = target.createPattern(this.noiseTile, 'repeat')
    this.noisePattern?.setTransform(new DOMMatrix().scale(dpr))
    this.noiseDpr = dpr
    return this.noisePattern
  }

  dispose() {
    const { gl, resources } = this
    this.gpuCanvas.removeEventListener('webglcontextlost', this.contextLost)
    this.gpuCanvas.removeEventListener('webglcontextrestored', this.initialize)
    if (gl && resources) {
      gl.deleteProgram(resources.program)
      gl.deleteBuffer(resources.buffer)
      gl.deleteTexture(resources.texture)
    }
    gl?.getExtension('WEBGL_lose_context')?.loseContext()
  }
}
