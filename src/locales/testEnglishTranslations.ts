import initTranslations from "@/app/i18n"
import english from "@/locales/en/en.json"

export async function initTestEnglishTranslations() {
  await initTranslations("en", ["en"], undefined, { en: { en: english } })
}
