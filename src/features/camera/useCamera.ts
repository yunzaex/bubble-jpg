import { useEffect, useState } from 'react'
import type { RefObject } from 'react'

type CameraStatus = 'idle' | 'requesting' | 'live' | 'error'

function cameraError(error: unknown) {
  const name = error instanceof DOMException ? error.name : ''
  switch (name) {
    case 'NotAllowedError':
    case 'SecurityError':
      return 'Camera permission was denied. Allow camera access in your browser and try again.'
    case 'NotFoundError':
      return 'No camera was found. Connect a camera and try again.'
    case 'NotReadableError':
    case 'AbortError':
      return 'The camera is unavailable. Close other apps using it and try again.'
    default:
      return 'The camera could not start. Check your camera and try again.'
  }
}

export function useCamera(videoRef: RefObject<HTMLVideoElement | null>) {
  const [status, setStatus] = useState<CameraStatus>('idle')
  const [message, setMessage] = useState('')
  const [request, setRequest] = useState(0)

  useEffect(() => {
    const video = videoRef.current
    if (!request || !video) return

    let cancelled = false
    let stream: MediaStream | undefined
    const onEnded = () => fail('The camera disconnected. Reconnect it and try again.')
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

    function fail(text: string) {
      cancelled = true
      release()
      setStatus('error')
      setMessage(text)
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
        fail('Camera access requires HTTPS or localhost in a supported browser.')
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
    message,
    start() {
      setMessage('')
      setStatus('requesting')
      setRequest((previous) => previous + 1)
    },
    stop() {
      setStatus('idle')
      setRequest(0)
    },
  }
}
