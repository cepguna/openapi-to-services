import { type ResponseKind, toPropertyKey, toSafeIdentifier, toTypeScriptType } from './utils';

interface Parameter {
  name: string;
  schema: { type: string; enum?: any[]; format?: string; items?: any };
  in?: string;
  required?: boolean;
}

export function generateFunctionApi(
  method: string,
  tag: string,
  url: string,
  summary: string,
  responseType: string,
  requestType: string,
  parameters: Parameter[] | null,
  stripPrefix: string = '/api/v1/',
  responseKind: ResponseKind = 'json',
  isMultipart: boolean = false,
  hasRequestBody: boolean = true,
): string {
  /**
   * Generates TypeScript API function code for a given HTTP method.
   * @param method - HTTP method (get, post, patch, put, delete)
   * @param tag - API tag for grouping
   * @param url - API endpoint URL
   * @param summary - Function name
   * @param responseType - Response TypeScript type
   * @param requestType - Request TypeScript type
   * @param parameters - Query or path parameters
   * @param stripPrefix - Prefix to strip from the URL
   * @param responseKind - Coarse response kind used to emit `responseType` for binary payloads
   * @param isMultipart - Whether the operation's request body is `multipart/form-data`
   * @returns Generated TypeScript function code
   */
  const endpoint = url.replace(stripPrefix, '').replace('_', '-');
  const dynamicSegments = endpoint
    .split('/')
    .filter((segment) => segment.startsWith('{') && segment.endsWith('}'))
    .map((segment) => toSafeIdentifier(segment.replace(/[{}]/g, '')));

  const dynamicParams = dynamicSegments.length > 0 ? `${dynamicSegments.join(': string, ')}: string` : '';

  const dynamicPath = endpoint
    .split('/')
    .map((segment) =>
      segment.startsWith('{') && segment.endsWith('}')
        ? `$\{${toSafeIdentifier(segment.replace(/[{}]/g, ''))}}`
        : segment,
    )
    .join('/');

  const queryParams = (parameters || [])
    .filter((param) => param.in === 'query')
    .map((param) => ({
      name: toPropertyKey(param.name),
      type: toTypeScriptType(param.schema),
      optional: !param.required,
    }));

  const queryParamTypes = queryParams
    .map((param) => `${param.name}${param.optional ? '?' : ''}: ${param.type}`)
    .join(', ');

  const dynamicType = requestType.replaceAll(' ', '') ? requestType.replaceAll(' ', '') : 'any';
  const resolvedResponseType = responseType.trim() || 'unknown';
  const responseTypeOption = responseKind === 'binary' ? ["responseType: 'blob'"] : [];

  /** Builds the Axios request options block, including `params`/`responseType` when needed. */
  const buildOptions = (withQueryParams: boolean): string => {
    const options = [...(withQueryParams ? ['params'] : []), ...responseTypeOption];
    return options.length > 0 ? `\n    ${options.join(',\n    ')},` : '';
  };

  switch (method.toLowerCase()) {
    case 'get':
      if (summary.toLowerCase().includes('all')) {
        return queryParamTypes
          ? `
const ${summary} = async (params: { ${queryParamTypes} }) => {
  return ApiHelper.get<${resolvedResponseType}>({
    source: '${endpoint}',${buildOptions(true)}
  });
};
`
          : `
const ${summary} = async () => {
  return ApiHelper.get<${resolvedResponseType}>({
    source: '${endpoint}',${buildOptions(false)}
  });
};
`;
      }
      if (queryParamTypes && dynamicParams) {
        return `
const ${summary} = async (${dynamicParams}, params: { ${queryParamTypes} }) => {
  return ApiHelper.get<${resolvedResponseType}>({
    source: \`${dynamicPath}\`,${buildOptions(true)}
  });
};
`;
      } else if (queryParamTypes) {
        return `
const ${summary} = async (params: { ${queryParamTypes} }) => {
  return ApiHelper.get<${resolvedResponseType}>({
    source: \`${dynamicPath}\`,${buildOptions(true)}
  });
};
`;
      }
      return `
const ${summary} = async (${[dynamicParams, queryParamTypes].filter(Boolean).join(', ')}) => {
  return ApiHelper.get<${resolvedResponseType}>({
    source: \`${dynamicPath}\`,${buildOptions(false)}
  });
};
`;
    case 'post':
      if (!hasRequestBody) {
        return `
const ${summary} = async (${dynamicParams}) => {
  return ApiHelper.create<undefined, ${resolvedResponseType}>({
    source: \`${dynamicPath}\`,
    body: undefined,
  });
};
`;
      }
      if (isMultipart) {
        return `
const ${summary} = async (${[dynamicParams, `body: ${dynamicType}`].filter(Boolean).join(', ')}) => {
  return ApiHelper.upload<${dynamicType}, ${resolvedResponseType}>({
    source: \`${dynamicPath}\`,
    body,
  });
};
`;
      }
      return `
const ${summary} = async (${[dynamicParams, `body: ${dynamicType}`].filter(Boolean).join(', ')}) => {
  return ApiHelper.create<${dynamicType}, ${resolvedResponseType}>({
    source: \`${dynamicPath}\`,
    body,
  });
};
`;
    case 'patch':
      return `
const ${summary} = async (${[dynamicParams, `body: ${dynamicType}`].filter(Boolean).join(', ')}) => {
  return ApiHelper.updatePatch<${dynamicType}, ${resolvedResponseType}>({
    source: \`${dynamicPath}\`,
    body,
  });
};
`;
    case 'put':
      return `
const ${summary} = async (${[dynamicParams, `body: ${dynamicType}`].filter(Boolean).join(', ')}) => {
  return ApiHelper.updatePut<${dynamicType}, ${resolvedResponseType}>({
    source: \`${dynamicPath}\`,
    body,
  });
};
`;
    case 'delete': {
      const deleteArgs = [dynamicParams, queryParamTypes ? `params: { ${queryParamTypes} }` : '']
        .filter(Boolean)
        .join(', ');
      return `
const ${summary} = async (${deleteArgs}) => {
  return ApiHelper.delete<any>({
    source: \`${dynamicPath}\`,${buildOptions(Boolean(queryParamTypes))}
  });
};
`;
    }
    default:
      return '';
  }
}
