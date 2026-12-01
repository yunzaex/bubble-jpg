import { useCallback, useEffect, useRef, useState } from 'react'
import type { RefObject } from 'react'

const FPS = 30
const MAX_MS = 30_000
export type CaptureStatus = 'idle' | 'preparing' | 'recording' | 'saving' | 'error'

export function captureFilename(extension: string, date = new Date()) {
  const p = (n: number) => String(n).padStart(2, '0')
  return `bubble-jpg_${date.getFullYear()}${p(date.getMonth() + 1)}${p(date.getDate())}_${p(date.getHours())}${p(date.getMinutes())}${p(date.getSeconds())}.${extension}`
}

export function chooseRecordingType() {
  if (typeof MediaRecorder === 'undefined' || typeof MediaRecorder.isTypeSupported !== 'function') return null
  return ['video/mp4;codecs=avc1.42E01E', 'video/mp4', 'video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm']
    .find((type) => MediaRecorder.isTypeSupported(type)) ?? null
}

function download(blob: Blob, extension: string, date: Date) {
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = captureFilename(extension, date)
  document.body.appendChild(link)
  link.click()
  link.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 60_000)
}

async function waitForDateFont() {
  let timeout = 0
  try {
    const fonts = await Promise.race([
      document.fonts.load('500 24px Rokkitt', '0123456789/'),
      new Promise<FontFace[]>((resolve) => { timeout = window.setTimeout(() => resolve([]), 2500) }),
    ])
    if (!fonts.length) return false
    // The scene draws on its own RAF after the font promise resolves.
    return await new Promise<boolean>((resolve) => {
      const deadline = window.setTimeout(() => resolve(false), 1000)
      requestAnimationFrame(() => requestAnimationFrame(() => { clearTimeout(deadline); resolve(true) }))
    })
  } catch { return false } finally { clearTimeout(timeout) }
}

export function useCapture(canvasRef: RefObject<HTMLCanvasElement | null>, videoRef: RefObject<HTMLVideoElement | null>, showDate: boolean) {
  const [status, setStatus] = useState<CaptureStatus>('idle')
  const [photoBusy, setPhotoBusy] = useState(false)
  const [elapsed, setElapsed] = useState(0)
  const [message, setMessage] = useState('')
  const [flash, setFlash] = useState(false)
  const lock = useRef(false)
  const photoLock = useRef(false)
  const alive = useRef(true)
  const saveAfterDisconnect = useRef(false)
  const session = useRef<{ recorder: MediaRecorder; stream: MediaStream; timer: number; started: number; width: number; height: number; date: Date; chunks: Blob[]; reason: string; failed: boolean; done: Promise<void>; resolve: () => void } | null>(null)
  const messageTimer = useRef(0)
  const flashTimer = useRef(0)
  const notify = useCallback((text: string) => {
    if (!alive.current) return
    setMessage(text)
    clearTimeout(messageTimer.current)
    messageTimer.current = window.setTimeout(() => setMessage(''), 3500)
  }, [])
  const ready = useCallback(async () => {
    const canvas = canvasRef.current
    const video = videoRef.current
    if (!canvas || !canvas.width || !canvas.height || !video || video.readyState < 2 || !video.videoWidth) throw new Error('Camera is not ready yet.')
    if (showDate && !await waitForDateFont()) throw new Error('Date font unavailable. Try again or turn off Date stamp.')
    if (!alive.current) throw new Error('Camera closed.')
    return canvas
  }, [canvasRef, videoRef, showDate])
  const photo = useCallback(async () => {
    if (photoLock.current) return
    photoLock.current = true
    setPhotoBusy(true)
    try {
      const canvas = await ready()
      const date = new Date()
      const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.92))
      if (!blob || blob.type !== 'image/jpeg' || !blob.size) throw new Error('Photo could not be created.')
      if (!alive.current) return
      download(blob, 'jpg', date)
      setFlash(true)
      clearTimeout(flashTimer.current)
      flashTimer.current = window.setTimeout(() => setFlash(false), 180)
      notify('Photo download started')
    } catch (error) { notify(error instanceof Error ? error.message : 'Photo could not be saved.') }
    finally { photoLock.current = false; if (alive.current) setPhotoBusy(false) }
  }, [ready, notify])
  const stop = useCallback((reason = '') => {
    const s = session.current
    if (!s) return Promise.resolve()
    if (s.recorder.state !== 'inactive') {
      s.reason = reason
      if (alive.current) setStatus('saving')
      try { s.recorder.stop() } catch { s.failed = true; s.stream.getTracks().forEach((t) => t.stop()); clearInterval(s.timer); session.current = null; lock.current = false; s.resolve(); if (alive.current) { setStatus('error'); notify('Recording could not be stopped.') } }
    }
    return s.done
  }, [notify])
  const record = useCallback(async () => {
    if (session.current) { void stop(); return }
    if (lock.current) return
    lock.current = true
    setStatus('preparing')
    let stream: MediaStream | undefined
    try {
      const canvas = await ready()
      const type = chooseRecordingType()
      if (!type || typeof canvas.captureStream !== 'function') throw new Error('Video recording is not supported in this browser.')
      stream = canvas.captureStream(FPS)
      const recorder = new MediaRecorder(stream, { mimeType: type })
      let resolve!: () => void
      const done = new Promise<void>((r) => { resolve = r })
      const s = { recorder, stream, timer: 0, started: performance.now(), width: canvas.width, height: canvas.height, date: new Date(), chunks: [] as Blob[], reason: '', failed: false, done, resolve }
      session.current = s
      recorder.ondataavailable = (event) => { if (event.data.size) s.chunks.push(event.data) }
      recorder.onerror = () => { s.failed = true; void stop() }
      recorder.onstop = () => {
        clearInterval(s.timer)
        s.stream.getTracks().forEach((track) => track.stop())
        session.current = null
        lock.current = false
        try {
          const mime = (s.chunks.find((chunk) => chunk.type)?.type || recorder.mimeType).split(';')[0].toLowerCase()
          const extension = mime === 'video/mp4' ? 'mp4' : mime === 'video/webm' ? 'webm' : null
          const blob = new Blob(s.chunks, { type: mime })
          if (s.failed || !extension || !blob.size) throw new Error('Recording could not be saved.')
          if (alive.current || saveAfterDisconnect.current) download(blob, extension, s.date)
          if (alive.current) { setStatus('idle'); notify(s.reason || 'Video download started') }
          saveAfterDisconnect.current = false
        } catch { if (alive.current) { setStatus('error'); notify('Recording could not be saved.') } }
        s.resolve()
      }
      recorder.start(1000)
      s.started = performance.now()
      setElapsed(0)
      setStatus('recording')
      s.timer = window.setInterval(() => {
        const ms = performance.now() - s.started
        if (alive.current) setElapsed(Math.floor(ms / 1000))
        if (canvas.width !== s.width || canvas.height !== s.height) void stop('Screen size changed. Video download started.')
        else if (ms >= MAX_MS) void stop('30 second limit reached. Video download started.')
      }, 200)
    } catch (error) {
      stream?.getTracks().forEach((t) => t.stop())
      session.current = null
      lock.current = false
      if (alive.current) { setStatus('error'); notify(error instanceof Error ? error.message : 'Recording could not start.') }
    }
  }, [canvasRef, ready, notify, stop])
  useEffect(() => {
    alive.current = true
    const cameraStream = videoRef.current?.srcObject
    const cameraTracks = cameraStream instanceof MediaStream ? cameraStream.getVideoTracks() : []
    const disconnected = () => { saveAfterDisconnect.current = true; void stop('Camera disconnected. Video download started.') }
    cameraTracks.forEach((track) => track.addEventListener('ended', disconnected))
    const pagehide = () => { void stop() }
    window.addEventListener('pagehide', pagehide)
    return () => {
      alive.current = false
      window.removeEventListener('pagehide', pagehide)
      cameraTracks.forEach((track) => track.removeEventListener('ended', disconnected))
      clearTimeout(messageTimer.current)
      clearTimeout(flashTimer.current)
      const s = session.current
      if (s) { clearInterval(s.timer); try { if (s.recorder.state !== 'inactive') s.recorder.stop() } catch { /* already closed */ } s.stream.getTracks().forEach((t) => t.stop()) }
    }
  }, [stop, videoRef])
  return { status, photoBusy, elapsed, message, flash, photo, record, stop }
}
