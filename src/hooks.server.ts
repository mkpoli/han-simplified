import { redirect, type Handle, type HandleFetch } from '@sveltejs/kit'
import { isLocale, LOCALE_COOKIE, negotiate } from '$lib/i18n'
import { colorSchemeOf, parseTheme, THEME_COOKIE, themeColorMedia } from '$lib/theme'

const UNPREFIXED = /^\/(design(?:\/|$)|media\/|data\/|og\/|sites\/|_app\/|robots\.txt$|favicon\.svg$)/

export const handleFetch: HandleFetch = async ({ event, request, fetch }) => {
  const url = new URL(request.url)
  if (url.origin === event.url.origin && url.pathname.startsWith('/data/') && event.platform?.env?.ASSETS) {
    return event.platform.env.ASSETS.fetch(request)
  }
  return fetch(request)
}

export const handle: Handle = async ({ event, resolve }) => {
  const { pathname, search } = event.url
  const first = pathname.split('/')[1]

  if (pathname.startsWith('/data/') && event.platform?.env?.ASSETS) {
    return event.platform.env.ASSETS.fetch(event.request)
  }

  if (!isLocale(first) && !UNPREFIXED.test(pathname)) {
    const locale = negotiate(
      event.cookies.get(LOCALE_COOKIE),
      event.request.headers.get('accept-language'),
    )
    redirect(302, `/${locale}${pathname === '/' ? '' : pathname}${search}`)
  }

  event.locals.locale = isLocale(first)
    ? first
    : negotiate(event.cookies.get(LOCALE_COOKIE), event.request.headers.get('accept-language'))
  event.locals.theme = parseTheme(event.cookies.get(THEME_COOKIE))

  const htmlLang = isLocale(first) ? first : 'en'
  const theme = event.locals.theme
  const response = await resolve(event, {
    transformPageChunk: ({ html }) =>
      html
        .replace('%lang%', htmlLang)
        .replace('%theme%', theme)
        .replace('%colorScheme%', colorSchemeOf(theme))
        .replace('%themeLightMedia%', themeColorMedia(theme, 'light'))
        .replace('%themeDarkMedia%', themeColorMedia(theme, 'dark')),
  })

  response.headers.set('x-content-type-options', 'nosniff')
  response.headers.set('referrer-policy', 'strict-origin-when-cross-origin')
  response.headers.set('x-frame-options', 'SAMEORIGIN')
  return response
}
