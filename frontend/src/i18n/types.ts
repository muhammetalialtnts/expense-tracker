/**
 * Turns the English dictionary's literal types into the shape every translation must have: the
 * same keys, strings for strings, and functions with the same parameters for messages that take
 * values. A missing or extra key in a translation is then a type error.
 */
export type Translation<T> = T extends string
  ? string
  : T extends (...args: infer Args) => string
    ? (...args: Args) => string
    : { [Key in keyof T]: Translation<T[Key]> }
