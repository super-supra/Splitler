import { useEffect, useRef } from 'react'
import lottie from 'lottie-web'
import animation from '../assets/groups-loader.json'

/** The app's loading animation (the uploaded Lottie file). Static first frame when reduced motion is on. */
/** Shown at the JSON's own 360 × 360 px; it only shrinks on screens narrower than that. */
export function Loader() {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!ref.current) return
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const anim = lottie.loadAnimation({
      container: ref.current, renderer: 'svg', loop: !reduce, autoplay: !reduce, animationData: animation,
    })
    if (reduce) anim.goToAndStop(0, true)
    return () => anim.destroy()
  }, [])
  return <div ref={ref} role="status" aria-label="Loading" style={{ width: 360, height: 360, maxWidth: '100%' }} />
}
