export type RouteThemeKey =
  | "home"
  | "watch"
  | "articles"
  | "music"
  | "community"
  | "merch"
  | "tickets"
  | "profile"

export interface RouteTheme {
  key: RouteThemeKey
  label: string
  accentHex: string
  secondaryHex: string
  glowRgba: string
  headerBg: string
  ambientOverlay: string
  pageAuraStyle: string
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
    secondaryHex: "#ffd166",
    glowRgba: "rgba(234, 111, 42, 0.24)",
    headerBg: "bg-[#05051f]/84 shadow-[0_8px_32px_rgba(0,0,0,0.45)]",
    ambientOverlay: "bg-gradient-to-r from-[#ea6f2a]/12 via-transparent to-[#ffd166]/10",
    pageAuraStyle:
      "radial-gradient(ellipse 70% 55% at 20% 0%, rgba(234,111,42,0.18), transparent 70%), radial-gradient(ellipse 55% 45% at 85% 5%, rgba(255,209,102,0.10), transparent 70%)",
    rimGradient: "bg-gradient-to-r from-transparent via-[#ea6f2a]/70 to-transparent",
    navActiveClass: "bg-[#ea6f2a] text-white shadow-sm shadow-[#ea6f2a]/30 font-bold",
    mobileActiveClass: "bg-[#ea6f2a]/20 text-[#ffd166] border border-[#ea6f2a]/40 font-bold",
    leftNavActiveClass: "bg-gradient-to-r from-[#ea6f2a] to-[#f07b38] text-white shadow-md shadow-[#ea6f2a]/25 font-bold",
    leftNavGlowClass: "bg-[#ea6f2a]/18",
    iconTintClass: "text-[#ea6f2a]",
  },
  watch: {
    key: "watch",
    label: "Watch & Shows",
    accentHex: "#ff5a36",
    secondaryHex: "#ea6f2a",
    glowRgba: "rgba(255, 90, 54, 0.28)",
    headerBg: "bg-[#0c0519]/86 shadow-[0_8px_32px_rgba(0,0,0,0.48),0_2px_18px_rgba(255,90,54,0.14)]",
    ambientOverlay: "bg-gradient-to-r from-[#ff5a36]/16 via-transparent to-[#ea6f2a]/12",
    pageAuraStyle:
      "radial-gradient(ellipse 75% 55% at 25% 0%, rgba(255,90,54,0.22), transparent 70%), radial-gradient(ellipse 55% 45% at 85% 8%, rgba(234,111,42,0.14), transparent 70%)",
    rimGradient: "bg-gradient-to-r from-transparent via-[#ff5a36]/80 to-transparent",
    navActiveClass: "bg-gradient-to-r from-[#ff5a36] to-[#ea6f2a] text-white shadow-sm shadow-[#ff5a36]/30 font-bold",
    mobileActiveClass: "bg-[#ff5a36]/20 text-[#ff8a70] border border-[#ff5a36]/40 font-bold",
    leftNavActiveClass: "bg-gradient-to-r from-[#ff5a36] to-[#ea6f2a] text-white shadow-md shadow-[#ff5a36]/25 font-bold",
    leftNavGlowClass: "bg-[#ff5a36]/18",
    iconTintClass: "text-[#ff5a36]",
  },
  articles: {
    key: "articles",
    label: "Editorial Press",
    accentHex: "#22b573",
    secondaryHex: "#34d399",
    glowRgba: "rgba(34, 181, 115, 0.26)",
    headerBg: "bg-[#041418]/86 shadow-[0_8px_32px_rgba(0,0,0,0.48),0_2px_18px_rgba(34,181,115,0.14)]",
    ambientOverlay: "bg-gradient-to-r from-[#22b573]/16 via-transparent to-[#34d399]/12",
    pageAuraStyle:
      "radial-gradient(ellipse 75% 55% at 25% 0%, rgba(34,181,115,0.20), transparent 70%), radial-gradient(ellipse 55% 45% at 85% 8%, rgba(52,211,153,0.12), transparent 70%)",
    rimGradient: "bg-gradient-to-r from-transparent via-[#22b573]/80 to-transparent",
    navActiveClass: "bg-[#22b573] text-[#05051f] shadow-sm shadow-[#22b573]/30 font-extrabold",
    mobileActiveClass: "bg-[#22b573]/20 text-[#34d399] border border-[#22b573]/40 font-bold",
    leftNavActiveClass: "bg-gradient-to-r from-[#22b573] to-[#34d399] text-[#05051f] shadow-md shadow-[#22b573]/25 font-extrabold",
    leftNavGlowClass: "bg-[#22b573]/18",
    iconTintClass: "text-[#34d399]",
  },
  music: {
    key: "music",
    label: "Music & Bands",
    accentHex: "#20efe0",
    secondaryHex: "#06b6d4",
    glowRgba: "rgba(32, 239, 224, 0.28)",
    headerBg: "bg-[#04111e]/86 shadow-[0_8px_32px_rgba(0,0,0,0.48),0_2px_18px_rgba(32,239,224,0.16)]",
    ambientOverlay: "bg-gradient-to-r from-[#20efe0]/16 via-transparent to-[#06b6d4]/12",
    pageAuraStyle:
      "radial-gradient(ellipse 75% 55% at 25% 0%, rgba(32,239,224,0.20), transparent 70%), radial-gradient(ellipse 55% 45% at 85% 8%, rgba(6,182,212,0.14), transparent 70%)",
    rimGradient: "bg-gradient-to-r from-transparent via-[#20efe0]/85 to-transparent",
    navActiveClass: "bg-[#20efe0] text-[#05051f] shadow-sm shadow-[#20efe0]/30 font-extrabold",
    mobileActiveClass: "bg-[#20efe0]/15 text-[#20efe0] border border-[#20efe0]/40 font-bold",
    leftNavActiveClass: "bg-gradient-to-r from-[#20efe0] to-[#06b6d4] text-[#05051f] shadow-md shadow-[#20efe0]/25 font-extrabold",
    leftNavGlowClass: "bg-[#20efe0]/18",
    iconTintClass: "text-[#20efe0]",
  },
  community: {
    key: "community",
    label: "The DECK & Community",
    accentHex: "#a855f7",
    secondaryHex: "#c084fc",
    glowRgba: "rgba(168, 85, 247, 0.30)",
    headerBg: "bg-[#0b0620]/86 shadow-[0_8px_32px_rgba(0,0,0,0.48),0_2px_18px_rgba(168,85,247,0.18)]",
    ambientOverlay: "bg-gradient-to-r from-[#a855f7]/18 via-transparent to-[#c084fc]/12",
    pageAuraStyle:
      "radial-gradient(ellipse 75% 55% at 25% 0%, rgba(168,85,247,0.22), transparent 70%), radial-gradient(ellipse 55% 45% at 85% 8%, rgba(192,132,252,0.14), transparent 70%)",
    rimGradient: "bg-gradient-to-r from-transparent via-[#a855f7]/85 to-transparent",
    navActiveClass: "bg-gradient-to-r from-[#9333ea] to-[#a855f7] text-white shadow-sm shadow-[#a855f7]/35 font-bold",
    mobileActiveClass: "bg-[#a855f7]/20 text-[#d8b4fe] border border-[#a855f7]/45 font-bold",
    leftNavActiveClass: "bg-gradient-to-r from-[#9333ea] to-[#a855f7] text-white shadow-md shadow-[#a855f7]/30 font-bold",
    leftNavGlowClass: "bg-[#a855f7]/20",
    iconTintClass: "text-[#c084fc]",
  },
  merch: {
    key: "merch",
    label: "StarCast Supply",
    accentHex: "#ffd166",
    secondaryHex: "#f59e0b",
    glowRgba: "rgba(255, 209, 102, 0.28)",
    headerBg: "bg-[#120d1a]/86 shadow-[0_8px_32px_rgba(0,0,0,0.48),0_2px_18px_rgba(255,209,102,0.16)]",
    ambientOverlay: "bg-gradient-to-r from-[#ffd166]/16 via-transparent to-[#f59e0b]/12",
    pageAuraStyle:
      "radial-gradient(ellipse 75% 55% at 25% 0%, rgba(255,209,102,0.18), transparent 70%), radial-gradient(ellipse 55% 45% at 85% 8%, rgba(245,158,11,0.14), transparent 70%)",
    rimGradient: "bg-gradient-to-r from-transparent via-[#ffd166]/80 to-transparent",
    navActiveClass: "bg-gradient-to-r from-[#ffd166] to-[#f59e0b] text-[#05051f] shadow-sm shadow-[#ffd166]/30 font-extrabold",
    mobileActiveClass: "bg-[#ffd166]/15 text-[#ffd166] border border-[#ffd166]/45 font-bold",
    leftNavActiveClass: "bg-gradient-to-r from-[#ffd166] to-[#f59e0b] text-[#05051f] shadow-md shadow-[#ffd166]/25 font-extrabold",
    leftNavGlowClass: "bg-[#ffd166]/18",
    iconTintClass: "text-[#ffd166]",
  },
  tickets: {
    key: "tickets",
    label: "Top City Tickets",
    accentHex: "#e843d5",
    secondaryHex: "#2de2e6",
    glowRgba: "rgba(232, 67, 213, 0.30)",
    headerBg: "bg-[#08051c]/88 shadow-[0_8px_32px_rgba(0,0,0,0.5),0_2px_20px_rgba(232,69,214,0.18)]",
    ambientOverlay: "bg-gradient-to-r from-[#e845d6]/18 via-transparent to-[#20efe0]/18",
    pageAuraStyle:
      "radial-gradient(ellipse 70% 55% at 20% 0%, rgba(232,67,213,0.22), transparent 70%), radial-gradient(ellipse 65% 50% at 85% 5%, rgba(45,226,230,0.18), transparent 70%)",
    rimGradient: "bg-gradient-to-r from-[#e845d6]/85 via-[#ffd166]/45 to-[#20efe0]/85",
    navActiveClass: "bg-gradient-to-r from-[#e845d6] to-[#20efe0] text-[#05051f] shadow-md font-extrabold",
    mobileActiveClass: "bg-[#e845d6]/20 text-[#ff8bf2] border border-[#e845d6]/45 font-bold",
    leftNavActiveClass: "bg-gradient-to-r from-[#e845d6] to-[#20efe0] text-[#05051f] shadow-md shadow-[#e845d6]/25 font-extrabold",
    leftNavGlowClass: "bg-[#e845d6]/20",
    iconTintClass: "text-[#ff8bf2]",
  },
  profile: {
    key: "profile",
    label: "Member Profile",
    accentHex: "#38bdf8",
    secondaryHex: "#818cf8",
    glowRgba: "rgba(56, 189, 248, 0.28)",
    headerBg: "bg-[#060d24]/86 shadow-[0_8px_32px_rgba(0,0,0,0.48),0_2px_18px_rgba(56,189,248,0.15)]",
    ambientOverlay: "bg-gradient-to-r from-[#38bdf8]/16 via-transparent to-[#818cf8]/12",
    pageAuraStyle:
      "radial-gradient(ellipse 75% 55% at 25% 0%, rgba(56,189,248,0.20), transparent 70%), radial-gradient(ellipse 55% 45% at 85% 8%, rgba(129,140,248,0.14), transparent 70%)",
    rimGradient: "bg-gradient-to-r from-transparent via-[#38bdf8]/80 to-transparent",
    navActiveClass: "bg-gradient-to-r from-[#38bdf8] to-[#818cf8] text-[#05051f] shadow-sm shadow-[#38bdf8]/30 font-extrabold",
    mobileActiveClass: "bg-[#38bdf8]/20 text-[#7dd3fc] border border-[#38bdf8]/45 font-bold",
    leftNavActiveClass: "bg-gradient-to-r from-[#38bdf8] to-[#818cf8] text-[#05051f] shadow-md shadow-[#38bdf8]/25 font-extrabold",
    leftNavGlowClass: "bg-[#38bdf8]/18",
    iconTintClass: "text-[#38bdf8]",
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
  if (
    path === "/profile" ||
    path.startsWith("/profile/") ||
    path.startsWith("/u/") ||
    path === "/dashboard" ||
    path.startsWith("/dashboard/")
  ) {
    return THEMES.profile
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
  if (href === "/profile") {
    return activePath === "/profile" || activePath.startsWith("/profile/") || activePath.startsWith("/u/")
  }
  return activePath === href || activePath.startsWith(`${href}/`)
}
