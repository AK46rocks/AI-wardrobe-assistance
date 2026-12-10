'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'

const LINKS = [
  { href: '/', label: 'Outfits' },
  { href: '/wardrobe', label: 'Wardrobe' },
]

export function NavLinks() {
  const pathname = usePathname()
  return (
    <nav className="flex gap-1">
      {LINKS.map((link) => {
        const active = link.href === '/' ? pathname === '/' : pathname.startsWith(link.href)
        return (
          <Link
            key={link.href}
            href={link.href}
            className={`rounded-full px-3 py-1.5 text-sm font-medium transition-colors ${
              active ? 'bg-stone-900 text-white' : 'text-stone-600 hover:bg-stone-200'
            }`}
          >
            {link.label}
          </Link>
        )
      })}
    </nav>
  )
}
