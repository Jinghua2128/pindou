import chinese from "./zh-CN.json";

export type Locale = "en" | "zh-CN";
export type Values = Record<string, string | number>;
export type Translator = (text: string, values?: Values) => string;

const dictionary: Record<string, string> = chinese;

/** Translate interface copy only; artwork IDs and user-entered text stay intact. */
export function translate(locale: Locale, text: string, values: Values = {}) {
  const key = text.trim();
  const translated =
    locale === "zh-CN" && Object.hasOwn(dictionary, key)
      ? dictionary[key]
      : undefined;
  const template =
    translated === undefined
      ? text
      : text.slice(0, text.length - text.trimStart().length) +
        translated +
        text.slice(text.trimEnd().length);
  return template.replace(/\{(\w+)\}/g, (token, name: string) =>
    Object.hasOwn(values, name) ? String(values[name]) : token,
  );
}
