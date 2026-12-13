import axios from 'axios';

export const REPLACE_RESPONSE_LIST = 'ResponseList';
export const REPLACE_RESPONSE_DETAIL = 'ResponseDetail';
export const REPLACE_RESPONSE_UPDATE = 'ResponseUpdate';
export const REPLACE_RESPONSE_CREATE = 'ResponseCreate';

export type ResponseKind = 'json' | 'text' | 'binary' | 'none';

const BINARY_CONTENT_TYPE_PREFIXES = [
  'application/octet-stream',
  'application/pdf',
  'application/zip',
  'application/gzip',
  'application/msword',
  'application/vnd.ms-excel',
  'application/vnd.ms-powerpoint',
  'application/vnd.openxmlformats-officedocument',
  'application/vnd.oasis.opendocument',
];

/**
 * Classifies a response content type into a coarse response kind.
 * Used to generate the correct TypeScript type and axios `responseType`.
 */
export function classifyContentType(contentType: string, schema: any): Exclude<ResponseKind, 'none'> {
  const normalized = contentType.split(';')[0].trim().toLowerCase();
  if (schema?.format === 'binary') return 'binary';
  if (normalized === 'application/json' || normalized.endsWith('+json')) return 'json';
  if (BINARY_CONTENT_TYPE_PREFIXES.some((prefix) => normalized.startsWith(prefix))) return 'binary';
  if (normalized.startsWith('image/') || normalized.startsWith('audio/') || normalized.startsWith('video/')) {
    return 'binary';
  }
  if (normalized.startsWith('text/')) return 'text';
  return 'text';
}

/**
 * Returns the TypeScript type for a binary/text download based on the response kind.
 */
export function responseKindToTsType(kind: ResponseKind): string {
  switch (kind) {
    case 'binary':
      return 'Blob';
    case 'text':
      return 'string';
    case 'json':
      return 'unknown';
    default:
      return 'void';
  }
}

/**
 * Maps an OpenAPI schema (query/path parameter or inline response body) to a TypeScript type.
 */
export function toTypeScriptType(schema: any): string {
  if (!schema) return 'unknown';
  if (Array.isArray(schema.enum) && schema.enum.length > 0) {
    return schema.enum.map((value: any) => (typeof value === 'string' ? `'${value}'` : String(value))).join(' | ');
  }
  switch (schema.type) {
    case 'integer':
    case 'number':
      return 'number';
    case 'boolean':
      return 'boolean';
    case 'array': {
      const itemsType = toTypeScriptType(schema.items);
      return itemsType.includes(' | ') ? `(${itemsType})[]` : `${itemsType}[]`;
    }
    case 'object':
      return 'Record<string, unknown>';
    case 'string':
      return schema.format === 'binary' ? 'Blob' : 'string';
    default:
      return 'unknown';
  }
}

/**
 * TS keywords/built-ins that must not be imported from a generated `types` module.
 */
export const BUILTIN_TS_TYPES = new Set([
  'any',
  'ArrayBuffer',
  'Blob',
  'boolean',
  'Date',
  'File',
  'never',
  'null',
  'number',
  'object',
  'string',
  'undefined',
  'unknown',
  'void',
]);

/**
 * Whether a generated type reference can be imported from the local `types` module,
 * i.e. it is a plain, exported identifier rather than a TS keyword or inline type expression.
 */
export function isImportableTypeName(type: string): boolean {
  return /^[A-Za-z_$][\w$]*$/.test(type) && !BUILTIN_TS_TYPES.has(type);
}


export function toCamelCase(text: string): string {
  /**
   * Transforms a given text into camel case, stripping any characters that are
   * not valid in a JS/TS identifier (parentheses, dots, slashes, etc.).
   * @param text - The input text to transform
   * @returns The transformed text in camel case
   */
  const words = text
    .replace(/[^a-zA-Z0-9]+/g, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (!words.length) return '';
  const camel = `${words[0]}${words
    .slice(1)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join('')}`;
  // Identifiers cannot start with a digit.
  return /^[0-9]/.test(camel) ? `_${camel}` : camel;
}

export function toKebabCase(text: string): string {
  /**
   * Transforms a given text into kebab case, safe to use as a file/folder name.
   * @param text - The input text to transform
   * @returns The transformed text in kebab case
   */
  const words = text
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2') // Split camelCase or PascalCase
    .replace(/[^a-zA-Z0-9]+/g, ' ') // Replace any other separator/punctuation
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  return words.map((word) => word.toLowerCase()).join('-');
}

export function toPascalCase(text: string): string {
  /**
   * Converts a given string to Pascal Case, stripping invalid identifier characters.
   * @param text - The input string to convert
   * @returns The PascalCase formatted string
   */
  const words = text
    .replace(/[^a-zA-Z0-9]+/g, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  const pascal = words.map((word) => word.charAt(0).toUpperCase() + word.slice(1)).join('');
  return /^[0-9]/.test(pascal) ? `_${pascal}` : pascal;
}

/**
 * Converts an arbitrary OpenAPI name into a safe JS/TS identifier while keeping
 * snake_case intact (used for path parameters such as `taxonomy_id`).
 */
export function toSafeIdentifier(name: string): string {
  const cleaned = name.replace(/[^a-zA-Z0-9_$]/g, '_');
  return /^[0-9]/.test(cleaned) ? `_${cleaned}` : cleaned;
}

/**
 * Returns a valid object type key. Non-identifier keys are quoted so names like
 * `filter[name]` or `condition[]` remain valid TypeScript.
 */
export function toPropertyKey(name: string): string {
  if (/^[A-Za-z_$][\w$]*$/.test(name)) return name;
  return `'${name.replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'`;
}


export async function fetchOpenapiSchema(endpointUrl: string): Promise<any> {
  /**
   * Fetches OpenAPI schema from the given endpoint.
   * @param endpointUrl - The URL of the OpenAPI endpoint
   * @returns The parsed JSON schema
   * @throws Exits the program on failure
   */
  try {
    const response = await axios.get(endpointUrl);
    return response.data;
  } catch (error) {
    console.error(`Request failed: ${error}`);
    console.error('Please ensure the API is running and accessible.');
    process.exit(1);
  }
}

export function extractText(inputText: string): string {
  /**
   * Extracts the portion of the input text after the last '_for_' substring.
   * @param inputText - The input string to extract from
   * @returns The extracted portion or the original string if '_for_' is not found
   */
  return inputText.includes('_for_') ? inputText.split('_for_').pop()! : inputText;
}

export function resolveRef(ref: string, schemas: Record<string, any>): any {
  /**
   * Resolves OpenAPI $ref recursively.
   * @param ref - The reference string (e.g., '#/components/schemas/MySchema')
   * @param schemas - The schemas object from OpenAPI
   * @returns The resolved schema
   */
  const refName = ref.split('/').pop()!;
  const schema = schemas[refName] ?? {};
  if ('allOf' in schema) {
    return schema.allOf.reduce(
      (acc: any, item: any) => ({
        ...acc,
        ...('$ref' in item ? resolveRef(item.$ref, schemas) : item),
      }),
      {},
    );
  }
  return schema;
}

export function collectRefs(schema: any): string[] {
  const refs: string[] = [];
  if (!schema) return refs;

  if ('$ref' in schema) {
    refs.push(schema.$ref);
  }
  if ('allOf' in schema) {
    schema.allOf?.forEach((item: any) => refs.push(...collectRefs(item)));
  }
  if ('anyOf' in schema) {
    schema.anyOf?.forEach((item: any) => refs.push(...collectRefs(item)));
  }
  if ('oneOf' in schema) {
    schema.oneOf?.forEach((item: any) => refs.push(...collectRefs(item)));
  }
  if ('items' in schema) {
    refs.push(...collectRefs(schema.items));
  }
  if ('properties' in schema) {
    Object.values(schema.properties).forEach((prop: any) => refs.push(...collectRefs(prop)));
  }
  return refs;
}
