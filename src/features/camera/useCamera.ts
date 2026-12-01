import { useEffect, useState } from 'react'
import type { RefObject } from 'react'

type CameraStatus = 'idle' | 'requesting' | 'live' | 'error'

function cameraError(error: unknown) {
  const name = error instanceof DOMException ? error.name : ''
  switch (name) {
    case 'NotAllowedError':
    case 'SecurityError':
      return { title: 'camera access is off', message: 'Camera permission was denied. Enable camera access in your browser settings.' }
    case 'NotFoundError':
      return { title: 'no camera found', message: 'Connect a camera and try again.' }
    case 'NotReadableError':
    case 'AbortError':
      return { title: 'camera unavailable', message: 'Close other apps using your camera and try again.' }
    default:
      return { title: 'camera unavailable', message: 'Check your camera and try again.' }
  }
}

export function useCamera(videoRef: RefObject<HTMLVideoElement | null>) {
  const [status, setStatus] = useState<CameraStatus>('idle')
  const [error, setError] = useState<{ title: string; message: string }>()
  const [request, setRequest] = useState(0)

  useEffect(() => {
    const video = videoRef.current
    if (!request || !video) return

    let cancelled = false
    let stream: MediaStream | undefined
    const onEnded = () => fail({ title: 'camera disconnected', message: 'Reconnect your camera and try again.' })
    function release() {
      if (!stream || !video) return
      for (const track of stream.getTracks()) {
        track.removeEventListener('ended', onEnded)
        track.stop()
      }
      if (video.srcObject === stream) {
        video.pause()
        video.srcObject = null
      }
      stream = undefined
    }

    function fail(failure: NonNullable<typeof error>) {
      cancelled = true
      release()
      setStatus('error')
      setError(failure)
      setRequest(0)
    }

    function onPageHide() {
      cancelled = true
      release()
      setStatus('idle')
      setRequest(0)
    }

    async function start() {
      if (!video) return
      if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) {
        fail({ title: 'camera unavailable', message: 'Camera access requires HTTPS or localhost in a supported browser.' })
        return
      }

      try {
        const result = await navigator.mediaDevices.getUserMedia({
          audio: false,
          video: { facingMode: { ideal: 'user' }, width: { ideal: 1280 }, height: { ideal: 720 } },
        })
        if (cancelled) {
          result.getTracks().forEach((track) => track.stop())
          return
        }

        stream = result
        for (const track of stream.getVideoTracks()) track.addEventListener('ended', onEnded)
        video.srcObject = stream
        await video.play()
        if (!cancelled && stream) setStatus('live')
      } catch (error) {
        if (!cancelled) fail(cameraError(error))
      }
    }

    window.addEventListener('pagehide', onPageHide)
    void start()
    return () => {
      cancelled = true
      window.removeEventListener('pagehide', onPageHide)
      release()
    }
  }, [request, videoRef])

  return {
    status,
    error,
    start() {
      setError(undefined)
      setStatus('requesting')
      setRequest((previous) => previous + 1)
    },
    stop() {
      setStatus('idle')
      setRequest(0)
    },
  }
}
