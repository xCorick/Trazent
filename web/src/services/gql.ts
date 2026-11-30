/**
 * Marca un documento GraphQL. No transforma nada: sirve para que Prettier y el editor
 * lo reconozcan, y permite insertar fragmentos con `${...}`.
 */
export const gql = (strings: TemplateStringsArray, ...fragments: string[]) =>
  strings.reduce((text, part, index) => text + part + (fragments[index] ?? ''), '');
