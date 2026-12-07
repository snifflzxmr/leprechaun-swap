'use client'

import { useEffect, useRef, useState } from 'react'
import { parseAddressUri } from '@/lib/address-uri'

type Detector = { detect: (source: HTMLVideoElement) => Promise<Array<{ rawValue?: string }>> }

export function AddressScan({ onAddress }: { onAddress: (address: string) => void }) {
  const videoRef = useRef<HTMLVideoElement>(null)
  const [message, setMessage] = useState('')
  const [open, setOpen] = useState(false)
  const onAddressRef = useRef(onAddress)

  useEffect(() => {
    onAddressRef.current = onAddress
  }, [onAddress])

  useEffect(() => {
    if (!open) return
    let stop = false
    let timer = 0
    let stream: MediaStream | null = null
    const video = videoRef.current
    if (!video || !navigator.mediaDevices?.getUserMedia) {
      setMessage('This browser has no camera access.')
      setOpen(false)
      return
    }

    const finish = (raw: string) => {
      stop = true
      window.clearInterval(timer)
      stream?.getTracks().forEach(track => track.stop())
      onAddressRef.current(parseAddressUri(raw).address)
      setOpen(false)
    }

    void (async () => {
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } })
      } catch {
        setMessage('Camera permission was denied.')
        setOpen(false)
        return
      }
      if (stop) {
        stream.getTracks().forEach(track => track.stop())
        return
      }
      video.srcObject = stream
      await video.play().catch(() => undefined)

      const Ctor = (window as Window & { BarcodeDetector?: new (opts: { formats: string[] }) => Detector }).BarcodeDetector
      const detector = Ctor ? new Ctor({ formats: ['qr_code'] }) : null
      const jsqr = detector ? null : (await import('jsqr').catch(() => null))?.default
      if (!detector && !jsqr) {
        setMessage('QR scanning is not available in this browser.')
        stream.getTracks().forEach(track => track.stop())
        setOpen(false)
        return
      }
      const canvas = document.createElement('canvas')
      timer = window.setInterval(async () => {
        if (stop || video.readyState < 2) return
        if (detector) {
          const codes = await detector.detect(video).catch(() => [])
          if (codes[0]?.rawValue) finish(codes[0].rawValue)
          return
        }
        canvas.width = video.videoWidth
        canvas.height = video.videoHeight
        const ctx = canvas.getContext('2d')
        if (!ctx || !jsqr) return
        ctx.drawImage(video, 0, 0)
        const frame = ctx.getImageData(0, 0, canvas.width, canvas.height)
        const code = jsqr(frame.data, frame.width, frame.height)
        if (code?.data) finish(code.data)
      }, 400)
    })()

    return () => {
      stop = true
      window.clearInterval(timer)
      stream?.getTracks().forEach(track => track.stop())
    }
  }, [open])

  return (
    <>
      <button type="button" className="text-txt-high-contrast text-xs font-semibold" onClick={() => { setMessage(''); setOpen(true) }} aria-label="Scan address QR">
        Scan
      </button>
      {message && <span className="text-txt-label-small sr-only">{message}</span>}
      {message && <span className="text-txt-label-small absolute -bottom-4 end-0 text-[10px]">{message}</span>}
      {open && (
        <div className="bg-body fixed inset-0 z-[70] flex flex-col items-center justify-center gap-3 p-4">
          <video ref={videoRef} className="max-h-[70vh] w-full max-w-md rounded-2xl bg-black" muted playsInline />
          <button type="button" className="rounded-full border px-4 py-2 text-sm" onClick={() => setOpen(false)}>
            Close
          </button>
          {message && <p className="text-txt-med-contrast text-sm">{message}</p>}
        </div>
      )}
    </>
  )
}
