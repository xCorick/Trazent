/**
 * Marca un documento GraphQL. No transforma nada: sirve para que Prettier y el editor
 * lo reconozcan, y permite insertar fragmentos con `${...}`.
 * Vive aparte de graphql.ts para que fragments.ts y session.ts no formen un ciclo de imports.
 */
export const gql = (strings: TemplateStringsArray, ...fragments: string[]) =>
  strings.reduce((text, part, index) => text + part + (fragments[index] ?? ''), '');
