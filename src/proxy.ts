import { NextResponse, type NextRequest } from 'next/server'

/**
 * Optional password protection. If APP_PASSWORD is set, the browser asks for a password
 * (any username) before showing the app or accepting uploads. Leave it empty for local use.
 */
export function proxy(request: NextRequest) {
  const password = process.env.APP_PASSWORD
  if (!password) return NextResponse.next()

  const header = request.headers.get('authorization')
  if (header?.startsWith('Basic ')) {
    const decoded = atob(header.slice(6))
    const supplied = decoded.slice(decoded.indexOf(':') + 1)
    if (supplied === password) return NextResponse.next()
  }

  return new NextResponse('Password required', {
    status: 401,
    headers: { 'WWW-Authenticate': 'Basic realm="Wardrobe"' },
  })
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico).*)'],
}
