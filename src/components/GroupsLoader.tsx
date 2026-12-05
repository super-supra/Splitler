import { useEffect, useRef } from 'react'
import lottie from 'lottie-web'
import animation from '../assets/groups-loader.json'

/** Loading state for the groups list: plays the uploaded Lottie animation (static frame if reduced motion is on). */
export function GroupsLoader() {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!ref.current) return
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    try {
      const anim = lottie.loadAnimation({
        container: ref.current, renderer: 'svg', loop: !reduce, autoplay: !reduce,
        animationData: animation,
      })
      if (reduce) anim.goToAndStop(0, true)
      return () => anim.destroy()
    } catch {
      return undefined
    }
  }, [])
  return (
    <div className="flex min-h-[60dvh] items-center justify-center" role="status" aria-label="Loading groups">
      <div ref={ref} className="size-30" aria-hidden />
    </div>
  )
}
