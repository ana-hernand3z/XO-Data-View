import { NextRequest, NextResponse } from 'next/server'

export default function proxy(req: NextRequest) {
  const path = req.nextUrl.pathname

  if (path === '/') return NextResponse.next()

  const hasSession = !!req.cookies.get('id_token')?.value

  if (!hasSession) {
    return NextResponse.redirect(new URL('/', req.nextUrl))
  }

  return NextResponse.next()
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico|api/).*)'],
}
