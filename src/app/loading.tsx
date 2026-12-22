import React from "react";

export default function RootLoadingSkeleton() {
  return (
    <div className="min-h-screen bg-cultivida-linen">
      <div className="h-20 animate-pulse border-b border-cultivida-forest/10 bg-white/80" />
      <div className="bg-cultivida-botanical/90 px-4 py-16">
        <div className="mx-auto grid max-w-7xl gap-10 lg:grid-cols-2">
          <div className="space-y-4">
            <div className="h-6 w-48 animate-pulse rounded-full bg-white/20" />
            <div className="h-14 w-full max-w-lg animate-pulse rounded-2xl bg-white/20" />
            <div className="h-20 w-full max-w-md animate-pulse rounded-2xl bg-white/15" />
            <div className="h-12 w-56 animate-pulse rounded-full bg-white/30" />
          </div>
          <div className="mx-auto h-80 w-72 animate-pulse rounded-3xl bg-white/15" />
        </div>
      </div>
      <div className="mx-auto max-w-7xl px-4 py-16">
        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
          {[1, 2, 3, 4].map((n) => (
            <div
              key={n}
              className="h-72 animate-pulse rounded-3xl border border-cultivida-forest/10 bg-white p-6"
            />
          ))}
        </div>
      </div>
    </div>
  );
}
