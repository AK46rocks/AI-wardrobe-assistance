import type { Metadata } from 'next'
import { Suspense } from 'react'
import { GeistMono } from 'geist/font/mono'
import { GeistSans } from 'geist/font/sans'
import { NavLinks } from '@/components/nav-links'
import './globals.css'

export const metadata: Metadata = {
  title: 'Wardrobe',
  description: 'Personal wardrobe with automatic outfit suggestions',
}

export default function RootLayout({ children }: LayoutProps<'/'>) {
  return (
    <html lang="en" className={`${GeistSans.variable} ${GeistMono.variable} h-full antialiased`}>
      <body className="flex min-h-full flex-col font-sans">
        <header className="sticky top-0 z-20 border-b border-stone-200 bg-stone-50/90 backdrop-blur">
          <div className="mx-auto flex h-14 max-w-5xl items-center justify-between px-4">
            <span className="text-lg font-semibold tracking-tight">Wardrobe</span>
            <Suspense fallback={<div className="h-8" />}>
              <NavLinks />
            </Suspense>
          </div>
        </header>
        <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-8">{children}</main>
      </body>
    </html>
  )
}
