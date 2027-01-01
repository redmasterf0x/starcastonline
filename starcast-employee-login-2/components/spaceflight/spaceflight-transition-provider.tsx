"use client"

import React, {
  createContext,
  useContext,
  useState,
  useEffect,
  useRef,
  useCallback,
  type ReactNode,
} from "react"
import { usePathname, useRouter } from "next/navigation"
import { getRouteTheme } from "@/lib/route-theme"
import { Compass, Volume2, VolumeX, Radio, Sparkles } from "lucide-react"
import { authClient } from "@/lib/auth-client"

export type TransitPhase = "idle" | "fading-out" | "warping" | "fading-in"

export type PlanetInfo = {
  id: string
  name: string
  designation: string
  sector: string
  color: string
  secondaryColor: string
  glowColor: string
  description: string
  distanceAu: string
}

export const PLANETS: Record<string, PlanetInfo> = {
  "/": {
    id: "solaria",
    name: "Solaria Prime",
    designation: "SECTOR 0 // SOLAR CORE",
    sector: "StarCast Main Broadcast",
    color: "#ea6f2a",
    secondaryColor: "#ffd166",
    glowColor: "rgba(234, 111, 42, 0.45)",
    description: "The thermonuclear broadcast heart of the StarCast system.",
    distanceAu: "0.00 AU",
  },
  "/watch": {
    id: "chronos",
    name: "Chronos",
    designation: "ORBIT-I // CYAN GIANT",
    sector: "Live Stream & Video Player",
    color: "#20efe0",
    secondaryColor: "#0984e3",
    glowColor: "rgba(32, 239, 224, 0.45)",
    description: "Gas giant radiating high-bandwidth video frequencies.",
    distanceAu: "0.38 AU",
  },
  "/shows": {
    id: "spectra",
    name: "Spectra",
    designation: "ORBIT-II // BINARY ARCHIVE",
    sector: "Original Series & Shows",
    color: "#e056fd",
    secondaryColor: "#686de0",
    glowColor: "rgba(224, 86, 253, 0.45)",
    description: "Twin planets storing the complete network episode library.",
    distanceAu: "0.72 AU",
  },
  "/community": {
    id: "agora",
    name: "Agora",
    designation: "ORBIT-III // RINGED COMMONS",
    sector: "Community & Message Boards",
    color: "#38ef7d",
    secondaryColor: "#11998e",
    glowColor: "rgba(56, 239, 125, 0.45)",
    description: "A ringed world echoing with discussions, stars, and chatter.",
    distanceAu: "1.00 AU",
  },
  "/portal": {
    id: "siren",
    name: "Siren",
    designation: "ORBIT-IV // RESONANT HAVEN",
    sector: "Artist & Studio Portal",
    color: "#22b573",
    secondaryColor: "#05c46b",
    glowColor: "rgba(34, 181, 115, 0.45)",
    description: "Harmonic world tuned for musicians, bands, and studio sessions.",
    distanceAu: "1.52 AU",
  },
  "/bands": {
    id: "siren",
    name: "Siren",
    designation: "ORBIT-IV // RESONANT HAVEN",
    sector: "Artist & Band Pages",
    color: "#22b573",
    secondaryColor: "#05c46b",
    glowColor: "rgba(34, 181, 115, 0.45)",
    description: "Harmonic world tuned for musicians, bands, and studio sessions.",
    distanceAu: "1.52 AU",
  },
  "/articles": {
    id: "chronicler",
    name: "The Chronicler",
    designation: "LUNAR ARCHIVE // CRYSTAL MOON",
    sector: "Editorial & Network News",
    color: "#a29bfe",
    secondaryColor: "#6c5ce7",
    glowColor: "rgba(162, 155, 254, 0.45)",
    description: "Crystalline satellite recording network dispatches and articles.",
    distanceAu: "2.77 AU",
  },
  "/sponsors": {
    id: "helios",
    name: "Helios Citadel",
    designation: "ORBITAL STATION // CITADEL",
    sector: "Sponsors & Commerce",
    color: "#f1c40f",
    secondaryColor: "#e67e22",
    glowColor: "rgba(241, 196, 15, 0.45)",
    description: "Golden superstructure powering network operations and sponsors.",
    distanceAu: "5.20 AU",
  },
  "/merch": {
    id: "emporium",
    name: "Helios Emporium",
    designation: "OUTPOST-IX // SUPPLY DEPOT",
    sector: "StarCast Supply Company",
    color: "#ffd166",
    secondaryColor: "#ea6f2a",
    glowColor: "rgba(255, 209, 102, 0.45)",
    description: "Orbital depot dispensing authentic StarCast apparel, caps, and broadcast gear.",
    distanceAu: "4.80 AU",
  },
  "/production": {
    id: "command",
    name: "Fleet Command",
    designation: "DEEP SPACE // MOTHERSHIP",
    sector: "Production & Crew Call",
    color: "#ff4757",
    secondaryColor: "#c0392b",
    glowColor: "rgba(255, 71, 87, 0.45)",
    description: "Flagship coordinating film crews, camera operators, and shoot calls.",
    distanceAu: "9.58 AU",
  },
  "/admin": {
    id: "command",
    name: "Fleet Command",
    designation: "RESTRICTED // CORE OVERRIDE",
    sector: "System Administration",
    color: "#ff4757",
    secondaryColor: "#c0392b",
    glowColor: "rgba(255, 71, 87, 0.45)",
    description: "Central command administering users, wages, and operations.",
    distanceAu: "9.58 AU",
  },
  "/dashboard": {
    id: "nexus",
    name: "Navigator Hub",
    designation: "ORBITAL DOCK // PERSONAL",
    sector: "Member Dashboard",
    color: "#74b9ff",
    secondaryColor: "#0984e3",
    glowColor: "rgba(116, 185, 255, 0.45)",
    description: "Private member quarters, timesheets, and messages.",
    distanceAu: "1.10 AU",
  },
}

export function resolvePlanet(pathname: string): PlanetInfo {
  if (PLANETS[pathname]) return PLANETS[pathname]

  const clean = pathname.replace(/\/$/, "")
  if (clean.startsWith("/bands")) return PLANETS["/bands"]
  if (clean.startsWith("/shows")) return PLANETS["/shows"]
  if (clean.startsWith("/articles")) return PLANETS["/articles"]
  if (clean.startsWith("/u/")) return PLANETS["/dashboard"]
  if (clean.startsWith("/profile")) return PLANETS["/dashboard"]

  return PLANETS["/"]
}

type SpaceflightContextType = {
  currentPlanet: PlanetInfo
  targetPlanet: PlanetInfo | null
  transitPath: string | null
  isWarping: boolean
  transitPhase: TransitPhase
  audioEnabled: boolean
  toggleAudio: () => void
  transitTo: (path: string) => void
}

const SpaceflightContext = createContext<SpaceflightContextType>({
  currentPlanet: PLANETS["/"],
  targetPlanet: null,
  transitPath: null,
  isWarping: false,
  transitPhase: "idle",
  audioEnabled: false,
  toggleAudio: () => {},
  transitTo: () => {},
})

export function useSpaceflight() {
  return useContext(SpaceflightContext)
}

function playSpaceshipTransitionAudio(enabled: boolean) {
  if (!enabled || typeof window === "undefined") return
  try {
    const AudioCtx = window.AudioContext || (window as any).webkitAudioContext
    if (!AudioCtx) return
    const ctx = new AudioCtx()

    // 1. Sub-bass hyperdrive jump sweep
    const osc = ctx.createOscillator()
    const gain = ctx.createGain()
    const filter = ctx.createBiquadFilter()

    osc.type = "sawtooth"
    filter.type = "lowpass"
    filter.frequency.setValueAtTime(70, ctx.currentTime)
    filter.frequency.exponentialRampToValueAtTime(280, ctx.currentTime + 0.18)
    filter.frequency.exponentialRampToValueAtTime(45, ctx.currentTime + 0.5)

    gain.gain.setValueAtTime(0.001, ctx.currentTime)
    gain.gain.linearRampToValueAtTime(0.08, ctx.currentTime + 0.12)
    gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.55)

    osc.connect(filter)
    filter.connect(gain)
    gain.connect(ctx.destination)

    osc.start()
    osc.stop(ctx.currentTime + 0.6)

    // 2. Spaceship airlock pneumatic pressure hiss
    const bufferSize = Math.floor(ctx.sampleRate * 0.2)
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate)
    const data = buffer.getChannelData(0)
    for (let i = 0; i < bufferSize; i++) {
      data[i] = Math.random() * 2 - 1
    }
    const noise = ctx.createBufferSource()
    noise.buffer = buffer
    const noiseFilter = ctx.createBiquadFilter()
    noiseFilter.type = "bandpass"
    noiseFilter.frequency.setValueAtTime(1600, ctx.currentTime)
    noiseFilter.frequency.exponentialRampToValueAtTime(500, ctx.currentTime + 0.2)
    noiseFilter.Q.setValueAtTime(2.5, ctx.currentTime)

    const noiseGain = ctx.createGain()
    noiseGain.gain.setValueAtTime(0.035, ctx.currentTime)
    noiseGain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.2)

    noise.connect(noiseFilter)
    noiseFilter.connect(noiseGain)
    noiseGain.connect(ctx.destination)

    noise.start()
    noise.stop(ctx.currentTime + 0.21)
  } catch {
    // Audio autoplay blocked or not permitted
  }
}

export function SpaceflightTransitionProvider({ children }: { children: ReactNode }) {
  const pathname = usePathname()
  const router = useRouter()
  const { data: session } = authClient.useSession()
  const hasLeftNav = Boolean(session?.user)

  const [currentPlanet, setCurrentPlanet] = useState<PlanetInfo>(() => resolvePlanet(pathname))
  const [targetPlanet, setTargetPlanet] = useState<PlanetInfo | null>(null)
  const [transitPath, setTransitPath] = useState<string | null>(null)
  const [transitPhase, setTransitPhase] = useState<TransitPhase>("idle")
  const [warpProgress, setWarpProgress] = useState(0)
  const [audioEnabled, setAudioEnabled] = useState(false)

  const isWarping = transitPhase !== "idle"

  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const animFrameRef = useRef<number | null>(null)
  const isNavigatingRef = useRef(false)

  // Starfield simulation data
  const starsRef = useRef<Array<{ x: number; y: number; z: number; pz: number }>>([])

  // Load audio preference
  useEffect(() => {
    try {
      const saved = localStorage.getItem("starcast_cosmic_audio")
      if (saved === "true") setAudioEnabled(true)
    } catch {}
  }, [])

  const toggleAudio = useCallback(() => {
    setAudioEnabled((prev) => {
      const next = !prev
      try {
        localStorage.setItem("starcast_cosmic_audio", String(next))
      } catch {}
      return next
    })
  }, [])

  // Sync current planet when pathname updates
  useEffect(() => {
    const planet = resolvePlanet(pathname)
    setCurrentPlanet(planet)
    setTransitPath(null)
  }, [pathname])

  // Spaceship transit: quick push-away of modules, airlock doors seal & open, no text
  const transitTo = useCallback(
    (targetPath: string) => {
      if (isNavigatingRef.current) return
      const target = resolvePlanet(targetPath)

      // If already on same target, just navigate normally
      if (targetPath === pathname) return

      // Reduced motion preference
      if (typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
        router.push(targetPath)
        return
      }

      isNavigatingRef.current = true
      setTargetPlanet(target)
      setTransitPath(targetPath)
      setTransitPhase("fading-out")
      setWarpProgress(0)

      playSpaceshipTransitionAudio(audioEnabled)

      // Snappy spaceship flight timeline
      const startTime = performance.now()
      const DURATION = 640 // ms total flight

      const updateProgress = (now: number) => {
        const elapsed = now - startTime
        const p = Math.min(1, elapsed / DURATION)
        setWarpProgress(p)

        if (p < 1) {
          requestAnimationFrame(updateProgress)
        }
      }
      requestAnimationFrame(updateProgress)

      // Stage 1: Quick push-away & doors sealed at 180ms. Push route into hyperspace.
      setTimeout(() => {
        setTransitPhase("warping")
        router.push(targetPath)
      }, 180)

      // Stage 2: Arrived! Doors slide open and new page modules push forward at 380ms.
      setTimeout(() => {
        setTransitPhase("fading-in")
      }, 380)

      // Stage 3: Return to idle at 660ms once doors have completely cleared the screen.
      setTimeout(() => {
        setTransitPhase("idle")
        setTargetPlanet(null)
        setTransitPath(null)
        isNavigatingRef.current = false
      }, 660)
    },
    [pathname, router, audioEnabled]
  )

  // Global link interception
  useEffect(() => {
    const handleDocumentClick = (e: MouseEvent) => {
      // Don't intercept if reduced motion is preferred
      if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return

      const anchor = (e.target as HTMLElement).closest("a")
      if (!anchor) return

      const href = anchor.getAttribute("href")
      if (!href) return

      // Skip external, hash, javascript, new tabs
      if (
        href.startsWith("http") ||
        href.startsWith("#") ||
        href.startsWith("mailto:") ||
        href.startsWith("tel:") ||
        anchor.target === "_blank" ||
        anchor.hasAttribute("download") ||
        e.ctrlKey ||
        e.metaKey ||
        e.shiftKey
      ) {
        return
      }

      try {
        const url = new URL(href, window.location.origin)
        if (url.origin !== window.location.origin) return
        if (url.pathname === pathname) return

        e.preventDefault()
        transitTo(url.pathname + url.search + url.hash)
      } catch {
        // Not a standard URL
      }
    }

    document.addEventListener("click", handleDocumentClick, { capture: true })
    return () => {
      document.removeEventListener("click", handleDocumentClick, { capture: true })
    }
  }, [pathname, transitTo])

  // Canvas starfield simulation (optimized with visibility throttling & mobile scaling)
  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext("2d")
    if (!ctx) return

    // Reduced motion preference: render single static starry background
    const prefersReducedMotion =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches

    let width = (canvas.width = window.innerWidth)
    let height = (canvas.height = window.innerHeight)

    const handleResize = () => {
      if (!canvas) return
      width = canvas.width = window.innerWidth
      height = canvas.height = window.innerHeight
    }
    window.addEventListener("resize", handleResize, { passive: true })

    // Scale star count by screen size: 140 on mobile, 260 on desktop for 60fps smoothness & battery efficiency
    const isMobile = width < 768
    const STAR_COUNT = isMobile ? 140 : 260
    const stars = Array.from({ length: STAR_COUNT }, () => ({
      x: (Math.random() - 0.5) * width * 2,
      y: (Math.random() - 0.5) * height * 2,
      z: Math.random() * width,
      pz: Math.random() * width,
    }))
    starsRef.current = stars

    let currentSpeed = 1.0
    let isTabActive = typeof document !== "undefined" ? document.visibilityState === "visible" : true

    const drawFrame = () => {
      ctx.clearRect(0, 0, width, height)

      // Target warp speed
      const targetSpeed = isWarping ? 38.0 : 1.1
      currentSpeed += (targetSpeed - currentSpeed) * 0.12

      const cx = width / 2
      const cy = height / 2

      for (let i = 0; i < stars.length; i++) {
        const star = stars[i]
        star.pz = star.z
        star.z -= currentSpeed

        if (star.z <= 0) {
          star.x = (Math.random() - 0.5) * width * 2
          star.y = (Math.random() - 0.5) * height * 2
          star.z = width
          star.pz = width
        }

        const k = 250 / star.z
        const px = star.x * k + cx
        const py = star.y * k + cy

        const pk = 250 / star.pz
        const ppx = star.x * pk + cx
        const ppy = star.y * pk + cy

        if (px >= 0 && px <= width && py >= 0 && py <= height) {
          const depthAlpha = Math.min(1, (1 - star.z / width) * 1.5)

          if (isWarping && currentSpeed > 5) {
            // Draw hyperspace streak lines
            ctx.beginPath()
            ctx.moveTo(ppx, ppy)
            ctx.lineTo(px, py)
            ctx.strokeStyle =
              targetPlanet?.color && Math.random() > 0.65
                ? targetPlanet.color
                : `rgba(245, 247, 255, ${depthAlpha * 0.9})`
            ctx.lineWidth = Math.min(3.5, (1 - star.z / width) * 4)
            ctx.stroke()
          } else {
            // Gentle ambient stars
            ctx.beginPath()
            const radius = Math.max(0.6, (1 - star.z / width) * 1.8)
            ctx.arc(px, py, radius, 0, Math.PI * 2)
            ctx.fillStyle = `rgba(245, 247, 255, ${depthAlpha * 0.75})`
            ctx.fill()
          }
        }
      }
    }

    if (prefersReducedMotion) {
      drawFrame()
      return () => {
        window.removeEventListener("resize", handleResize)
      }
    }

    const render = () => {
      if (!isTabActive) return
      drawFrame()
      animFrameRef.current = requestAnimationFrame(render)
    }

    // Stop CPU/GPU cycles when tab is backgrounded
    const handleVisibilityChange = () => {
      if (document.hidden) {
        isTabActive = false
        if (animFrameRef.current) cancelAnimationFrame(animFrameRef.current)
      } else {
        isTabActive = true
        animFrameRef.current = requestAnimationFrame(render)
      }
    }
    document.addEventListener("visibilitychange", handleVisibilityChange)

    render()

    return () => {
      window.removeEventListener("resize", handleResize)
      document.removeEventListener("visibilitychange", handleVisibilityChange)
      if (animFrameRef.current) cancelAnimationFrame(animFrameRef.current)
    }
  }, [isWarping, targetPlanet])

  const destination = targetPlanet || currentPlanet

  const isAuthPage =
    pathname?.startsWith("/login") ||
    pathname?.startsWith("/signup") ||
    pathname?.startsWith("/reset-password") ||
    pathname?.startsWith("/check-email")

  return (
    <SpaceflightContext.Provider
      value={{
        currentPlanet,
        targetPlanet,
        transitPath,
        isWarping,
        transitPhase,
        audioEnabled,
        toggleAudio,
        transitTo,
      }}
    >
      {/* Background Starfield Canvas */}
      <canvas
        ref={canvasRef}
        className="print:hidden pointer-events-none fixed inset-0 z-0 opacity-80"
        style={{ mixBlendMode: "screen" }}
        aria-hidden="true"
      />

      {/* Modern 2026 Broadcast Light-Sweep Stinger (Route-color-coordinated, iOS Safari GPU-safe, never clips or sticks) */}
      {(() => {
        const stingerTheme = getRouteTheme(transitPath || pathname)
        const isActive = transitPhase === "fading-out" || transitPhase === "warping"
        return (
          <div
            className={`print:hidden fixed pointer-events-none overflow-hidden transition-opacity duration-300 transform-gpu ${
              isAuthPage
                ? "inset-0 h-[100dvh] z-[60]"
                : hasLeftNav
                ? "inset-0 h-[100dvh] z-[60] lg:h-auto lg:top-[72px] lg:bottom-0 lg:right-0 lg:left-56 xl:left-60 lg:z-[35]"
                : "inset-0 h-[100dvh] z-[60] lg:h-auto lg:top-[72px] lg:bottom-0 lg:inset-x-0 lg:z-[35]"
            } ${isActive ? "opacity-100" : "opacity-0"}`}
            style={{
              WebkitBackfaceVisibility: "hidden",
              backfaceVisibility: "hidden",
              willChange: "opacity",
            }}
            aria-hidden="true"
          >
            {/* Deep-space veil (95% opaque base on mobile so closing menu text never bleeds through; frosted glass on sm+) */}
            <div
              className="absolute inset-0 bg-[#05051f]/95 sm:bg-transparent sm:backdrop-blur-md"
              style={{
                backgroundImage: `radial-gradient(circle at 50% 45%, ${stingerTheme.glowRgba}, rgba(5, 5, 31, 0.90) 68%)`,
              }}
            />

            {/* Sleek horizontal neon broadcast light-sweep beam */}
            <div
              className={`absolute inset-x-0 top-1/2 -translate-y-1/2 h-[2px] transition-transform duration-300 ease-out transform-gpu ${
                isActive ? "scale-x-100 opacity-90" : "scale-x-0 opacity-0"
              }`}
              style={{
                background: `linear-gradient(90deg, transparent 0%, ${stingerTheme.accentHex} 35%, ${stingerTheme.secondaryHex} 65%, transparent 100%)`,
                boxShadow: `0 0 20px ${stingerTheme.accentHex}`,
                willChange: "transform, opacity",
              }}
            />

            {/* Centered High-Contrast Monochrome StarCast Mascot Logo with Pure Radial-Gradient Backlight (no blur-3xl/drop-shadow WebKit bugs) */}
            <div className="absolute inset-0 flex items-center justify-center p-4">
              <div
                className={`relative flex items-center justify-center transition-transform duration-300 ease-out transform-gpu ${
                  isActive ? "scale-100" : "scale-95"
                }`}
                style={{
                  WebkitBackfaceVisibility: "hidden",
                  backfaceVisibility: "hidden",
                  willChange: "transform",
                }}
              >
                {/* Smooth pure radial-gradient halo (100% iOS Safari GPU-safe — zero blur-3xl clipping) */}
                <div
                  className="pointer-events-none absolute w-64 h-64 sm:w-80 sm:h-80 rounded-full"
                  style={{
                    background: `radial-gradient(circle, ${stingerTheme.accentHex}d9 0%, ${stingerTheme.secondaryHex}66 34%, ${stingerTheme.accentHex}1f 56%, transparent 72%)`,
                  }}
                />
                {/* Crisp monochrome StarCast mascot (explicit dimensions + eager/sync decode so iPhone never stretches or pops) */}
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src="/images/starcast-mascot.webp"
                  alt=""
                  width={192}
                  height={192}
                  loading="eager"
                  decoding="sync"
                  className="relative w-32 h-32 sm:w-48 sm:h-48 aspect-square shrink-0 object-contain opacity-95 select-none"
                  style={{
                    filter: "grayscale(1) contrast(1.3) brightness(1.08)",
                    WebkitTransform: "translateZ(0)",
                    transform: "translateZ(0)",
                  }}
                />
              </div>
            </div>
          </div>
        )
      })()}

      {/* Content wrapper */}
      <div className="relative z-10">
        {children}
      </div>
    </SpaceflightContext.Provider>
  )
}
