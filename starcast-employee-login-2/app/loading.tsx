export default function Loading() {
  return (
    <div className="min-h-[calc(100vh-4.5rem)] w-full px-4 py-8 sm:py-12">
      <div className="mx-auto max-w-6xl space-y-6 animate-pulse">
        {/* Hero / Header Skeleton */}
        <div className="rounded-2xl border border-white/[0.07] bg-white/[0.03] p-6 sm:p-8 space-y-4">
          <div className="h-3 w-32 rounded-full bg-[#20efe0]/20" />
          <div className="h-8 sm:h-10 w-2/3 max-w-md rounded-xl bg-white/[0.08]" />
          <div className="h-4 w-full max-w-xl rounded-lg bg-white/[0.05]" />
          <div className="flex gap-3 pt-2">
            <div className="h-10 w-32 rounded-xl bg-[#ea6f2a]/25" />
            <div className="h-10 w-28 rounded-xl bg-white/[0.06]" />
          </div>
        </div>

        {/* 3-Column Card Grid Skeleton */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {[0, 1, 2].map((i) => (
            <div
              key={i}
              className="rounded-2xl border border-white/[0.07] bg-white/[0.03] overflow-hidden"
            >
              <div className="h-44 w-full bg-white/[0.05]" />
              <div className="p-5 space-y-3">
                <div className="h-3 w-24 rounded-full bg-white/[0.06]" />
                <div className="h-5 w-4/5 rounded-lg bg-white/[0.09]" />
                <div className="h-3.5 w-3/5 rounded-lg bg-white/[0.05]" />
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
