export type RouteThemeKey =
  | "home"
  | "watch"
  | "articles"
  | "music"
  | "community"
  | "merch"
  | "tickets"

export interface RouteTheme {
  key: RouteThemeKey
  label: string
  accentHex: string
  headerBg: string
  ambientOverlay: string
  rimGradient: string
  navActiveClass: string
  mobileActiveClass: string
  leftNavActiveClass: string
  leftNavGlowClass: string
  iconTintClass: string
}

const THEMES: Record<RouteThemeKey, RouteTheme> = {
  home: {
    key: "home",
    label: "Broadcast Network",
    accentHex: "#ea6f2a",
    headerBg: "bg-[#05051f]/84 shadow-[0_8px_32px_rgba(0,0,0,0.45)]",
    ambientOverlay: "bg-gradient-to-r from-[#ea6f2a]/10 via-transparent to-[#ffd166]/8",
    rimGradient: "bg-gradient-to-r from-transparent via-[#ea6f2a]/65 to-transparent",
    navActiveClass: "bg-[#ea6f2a] text-white shadow-sm shadow-[#ea6f2a]/30 font-bold",
    mobileActiveClass: "bg-[#ea6f2a]/20 text-[#ffd166] border border-[#ea6f2a]/40 font-bold",
    leftNavActiveClass: "bg-gradient-to-r from-[#ea6f2a] to-[#f07b38] text-white shadow-md shadow-[#ea6f2a]/25 font-bold",
    leftNavGlowClass: "bg-[#ea6f2a]/14",
    iconTintClass: "text-[#ea6f2a]",
  },
  watch: {
    key: "watch",
    label: "Watch & Shows",
    accentHex: "#ff5a36",
    headerBg: "bg-[#0c0519]/86 shadow-[0_8px_32px_rgba(0,0,0,0.48),0_2px_18px_rgba(255,90,54,0.12)]",
    ambientOverlay: "bg-gradient-to-r from-[#ff5a36]/14 via-transparent to-[#ea6f2a]/10",
    rimGradient: "bg-gradient-to-r from-transparent via-[#ff5a36]/75 to-transparent",
    navActiveClass: "bg-gradient-to-r from-[#ff5a36] to-[#ea6f2a] text-white shadow-sm shadow-[#ff5a36]/30 font-bold",
    mobileActiveClass: "bg-[#ff5a36]/20 text-[#ff8a70] border border-[#ff5a36]/40 font-bold",
    leftNavActiveClass: "bg-gradient-to-r from-[#ff5a36] to-[#ea6f2a] text-white shadow-md shadow-[#ff5a36]/25 font-bold",
    leftNavGlowClass: "bg-[#ff5a36]/15",
    iconTintClass: "text-[#ff5a36]",
  },
  articles: {
    key: "articles",
    label: "Editorial Press",
    accentHex: "#22b573",
    headerBg: "bg-[#041418]/86 shadow-[0_8px_32px_rgba(0,0,0,0.48),0_2px_18px_rgba(34,181,115,0.12)]",
    ambientOverlay: "bg-gradient-to-r from-[#22b573]/14 via-transparent to-[#34d399]/10",
    rimGradient: "bg-gradient-to-r from-transparent via-[#22b573]/75 to-transparent",
    navActiveClass: "bg-[#22b573] text-[#05051f] shadow-sm shadow-[#22b573]/30 font-extrabold",
    mobileActiveClass: "bg-[#22b573]/20 text-[#34d399] border border-[#22b573]/40 font-bold",
    leftNavActiveClass: "bg-gradient-to-r from-[#22b573] to-[#34d399] text-[#05051f] shadow-md shadow-[#22b573]/25 font-extrabold",
    leftNavGlowClass: "bg-[#22b573]/15",
    iconTintClass: "text-[#34d399]",
  },
  music: {
    key: "music",
    label: "Music & Bands",
    accentHex: "#20efe0",
    headerBg: "bg-[#04111e]/86 shadow-[0_8px_32px_rgba(0,0,0,0.48),0_2px_18px_rgba(32,239,224,0.14)]",
    ambientOverlay: "bg-gradient-to-r from-[#20efe0]/14 via-transparent to-[#06b6d4]/10",
    rimGradient: "bg-gradient-to-r from-transparent via-[#20efe0]/80 to-transparent",
    navActiveClass: "bg-[#20efe0] text-[#05051f] shadow-sm shadow-[#20efe0]/30 font-extrabold",
    mobileActiveClass: "bg-[#20efe0]/15 text-[#20efe0] border border-[#20efe0]/40 font-bold",
    leftNavActiveClass: "bg-gradient-to-r from-[#20efe0] to-[#06b6d4] text-[#05051f] shadow-md shadow-[#20efe0]/25 font-extrabold",
    leftNavGlowClass: "bg-[#20efe0]/15",
    iconTintClass: "text-[#20efe0]",
  },
  community: {
    key: "community",
    label: "The DECK & Community",
    accentHex: "#a855f7",
    headerBg: "bg-[#0b0620]/86 shadow-[0_8px_32px_rgba(0,0,0,0.48),0_2px_18px_rgba(168,85,247,0.16)]",
    ambientOverlay: "bg-gradient-to-r from-[#a855f7]/16 via-transparent to-[#c084fc]/10",
    rimGradient: "bg-gradient-to-r from-transparent via-[#a855f7]/80 to-transparent",
    navActiveClass: "bg-gradient-to-r from-[#9333ea] to-[#a855f7] text-white shadow-sm shadow-[#a855f7]/35 font-bold",
    mobileActiveClass: "bg-[#a855f7]/20 text-[#d8b4fe] border border-[#a855f7]/45 font-bold",
    leftNavActiveClass: "bg-gradient-to-r from-[#9333ea] to-[#a855f7] text-white shadow-md shadow-[#a855f7]/30 font-bold",
    leftNavGlowClass: "bg-[#a855f7]/16",
    iconTintClass: "text-[#c084fc]",
  },
  merch: {
    key: "merch",
    label: "StarCast Supply",
    accentHex: "#ffd166",
    headerBg: "bg-[#120d1a]/86 shadow-[0_8px_32px_rgba(0,0,0,0.48),0_2px_18px_rgba(255,209,102,0.14)]",
    ambientOverlay: "bg-gradient-to-r from-[#ffd166]/14 via-transparent to-[#f59e0b]/10",
    rimGradient: "bg-gradient-to-r from-transparent via-[#ffd166]/75 to-transparent",
    navActiveClass: "bg-gradient-to-r from-[#ffd166] to-[#f59e0b] text-[#05051f] shadow-sm shadow-[#ffd166]/30 font-extrabold",
    mobileActiveClass: "bg-[#ffd166]/15 text-[#ffd166] border border-[#ffd166]/45 font-bold",
    leftNavActiveClass: "bg-gradient-to-r from-[#ffd166] to-[#f59e0b] text-[#05051f] shadow-md shadow-[#ffd166]/25 font-extrabold",
    leftNavGlowClass: "bg-[#ffd166]/14",
    iconTintClass: "text-[#ffd166]",
  },
  tickets: {
    key: "tickets",
    label: "Top City Tickets",
    accentHex: "#e843d5",
    headerBg: "bg-[#08051c]/88 shadow-[0_8px_32px_rgba(0,0,0,0.5),0_2px_20px_rgba(232,69,214,0.16)]",
    ambientOverlay: "bg-gradient-to-r from-[#e845d6]/16 via-transparent to-[#20efe0]/16",
    rimGradient: "bg-gradient-to-r from-[#e845d6]/85 via-[#ffd166]/45 to-[#20efe0]/85",
    navActiveClass: "bg-gradient-to-r from-[#e845d6] to-[#20efe0] text-[#05051f] shadow-md font-extrabold",
    mobileActiveClass: "bg-[#e845d6]/20 text-[#ff8bf2] border border-[#e845d6]/45 font-bold",
    leftNavActiveClass: "bg-gradient-to-r from-[#e845d6] to-[#20efe0] text-[#05051f] shadow-md shadow-[#e845d6]/25 font-extrabold",
    leftNavGlowClass: "bg-[#e845d6]/16",
    iconTintClass: "text-[#ff8bf2]",
  },
}

export function getRouteTheme(pathname?: string | null): RouteTheme {
  const path = (pathname || "/").toLowerCase()
  if (path === "/tickets" || path.startsWith("/tickets/") || path.startsWith("/events/")) {
    return THEMES.tickets
  }
  if (path === "/watch" || path.startsWith("/watch/") || path === "/shows" || path.startsWith("/shows/")) {
    return THEMES.watch
  }
  if (path === "/articles" || path.startsWith("/articles/")) {
    return THEMES.articles
  }
  if (path === "/music" || path.startsWith("/music/") || path === "/bands" || path.startsWith("/bands/")) {
    return THEMES.music
  }
  if (path === "/community" || path.startsWith("/community/")) {
    return THEMES.community
  }
  if (path === "/merch" || path.startsWith("/merch/")) {
    return THEMES.merch
  }
  return THEMES.home
}

export function isRouteLinkActive(activePath: string, href: string): boolean {
  if (href === "/") return activePath === "/"
  if (href === "/watch") {
    return activePath === "/watch" || activePath.startsWith("/watch/") || activePath === "/shows" || activePath.startsWith("/shows/")
  }
  if (href === "/music") {
    return activePath === "/music" || activePath.startsWith("/music/") || activePath === "/bands" || activePath.startsWith("/bands/")
  }
  if (href === "/tickets") {
    return activePath === "/tickets" || activePath.startsWith("/tickets/") || activePath.startsWith("/events/")
  }
  return activePath === href || activePath.startsWith(`${href}/`)
}
