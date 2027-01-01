/** Every two-letter code of ISO 639-1. */
const CODES =
  "aa ab ae af ak am an ar as av ay az ba be bg bi bm bn bo br bs ca ce ch co cr cs cu cv cy da de dv dz ee el en eo es et eu fa ff fi fj fo fr fy ga gd gl gn gu gv ha he hi ho hr ht hu hy hz ia id ie ig ii ik io is it iu ja jv ka kg ki kj kk kl km kn ko kr ks ku kv kw ky la lb lg li ln lo lt lu lv mg mh mi mk ml mn mr ms mt my na nb nd ne ng nl nn no nr nv ny oc oj om or os pa pi pl ps pt qu rm rn ro ru rw sa sc sd se sg si sk sl sm sn so sq sr ss st su sv sw ta te tg th ti tk tl tn to tr ts tt tw ty ug uk ur uz ve vi vo wa wo xh yi yo za zh zu"

const names = new Intl.DisplayNames(undefined, { type: "language" })

/** The name of a language, or the code itself when a book has one that does not exist. */
export const languageName = (code: string): string => {
  try {
    return names.of(code) ?? code
  } catch {
    return code
  }
}

export type Language = { code: string; name: string }

// Chromium comes with no name for a quarter of them, and a bare `cr` in the list says nothing.
const LANGUAGES: Language[] = CODES.split(" ")
  .map((code) => ({ code, name: languageName(code) }))
  .filter(({ code, name }) => name !== code)

/** The languages by name, with the one that the book has now, such as `pt-BR` or `eng`. */
export const languagesWith = (current: string): Language[] => {
  const isListed = !current || LANGUAGES.some(({ code }) => code === current)
  return [
    ...LANGUAGES,
    ...(isListed ? [] : [{ code: current, name: languageName(current) }]),
  ].toSorted((a, b) => a.name.localeCompare(b.name))
}
