import {
  toCamelCase,
  toKebabCase,
  toPascalCase,
  toPropertyKey,
  toSafeIdentifier,
  type ResponseKind,
  toTypeScriptType,
} from './utils';

interface Parameter {
  name: string;
  schema: { type: string; enum?: any[]; format?: string; items?: any };
  in?: string;
  required?: boolean;
}

interface DtoCode {
  [key: string]: string;
}

export function generateHookFunctionApi(
  method: string,
  tag: string,
  url: string,
  summary: string,
  responseType: string,
  requestType: string,
  fnName: string,
  parameters: Parameter[] | null,
  dtoCode: DtoCode,
  responseKind: ResponseKind = 'json',
  hasRequestBody: boolean = true,
): string {
  /**
   * Generates TypeScript React hook function code for an API operation.
   * @param method - HTTP method (get, post, patch, put, delete)
   * @param tag - API tag for grouping
   * @param url - API endpoint URL
   * @param summary - Hook function name
   * @param responseType - Response TypeScript type
   * @param requestType - Request TypeScript type
   * @param fnName - API function name to call
   * @param parameters - Query or path parameters
   * @param dtoCode - DTO properties for select hooks
   * @param responseKind - Coarse response kind; non-JSON payloads are returned as-is
   * @returns Generated TypeScript hook function code
   */
  const params = parameters || [];
  const isRawResponse = responseKind !== 'json';
  const dynamicSegments = url
    .split('/')
    .filter((segment) => segment.startsWith('{') && segment.endsWith('}'))
    .map((segment) => toSafeIdentifier(segment.replace(/[{}]/g, '')));

  const dynamicParams = dynamicSegments.length > 0 ? `${dynamicSegments.join(': string, ')}: string` : '';

  const queryParams = params
    .filter((param) => param.in === 'query')
    .map((param) => ({
      name: toPropertyKey(param.name),
      type: toTypeScriptType(param.schema),
      optional: !param.required,
    }));

  const queryParamTypes = queryParams
    .map((param) => `${param.name}${param.optional ? '?' : ''}: ${param.type}`)
    .join(', ');

  const isQueryExists = queryParamTypes ? 'query' : '';
  const dynamicType = requestType.replaceAll(' ', '') ? requestType.replaceAll(' ', '') : 'any'
  const useSelectName = toCamelCase(`useSelect ${summary.replace('useGetAll', '')}`);
  const capitalTag = toPascalCase(tag);
  const labelSelect = ['name', 'title', 'label'].find((key) => key in dtoCode) || 'id';

  let hookFunction = '';
  console.log('summar', summary);
  if (responseKind === 'json' && method === 'get' && summary.toLowerCase().includes('all')) {
    hookFunction += `
export const ${useSelectName} = (${
      queryParamTypes ? `query: { ${queryParamTypes} }, ` : ''
    }options?: TQueryOptions) => {
  const [listData, setListData] = useState<{ label: string; value: string; data: any }[]>([]);
  const { isPending, isError, error, data, refetch } = useAppQuery<${responseType}>(
    ['${tag}', 'select-${tag}', ${isQueryExists}],
    () => ${fnName}(${isQueryExists}),
    options
  );

  useEffect(() => {
    const resData = data?.data;
    if (Array.isArray(resData)) {
      setListData(resData.map((item: any) => ({
        value: item?.id,
        label: \`\${item?.${labelSelect}}\`,
        data: item
      })));
    }
  }, [data, isError]);

  return {
    isLoading${capitalTag}: isPending,
    isError${capitalTag}: isError,
    error${capitalTag}: error,
    data${capitalTag}: listData,
    refetch${capitalTag}: refetch
  };
};
`;

    hookFunction += `
export const ${summary} = (${queryParamTypes ? `query: { ${queryParamTypes} }, ` : ''}options?: TQueryOptions) => {
  const response = useAppQuery<${responseType}>(
    ['${tag}', '${toKebabCase(summary)}', ${isQueryExists}],
    () => ${fnName}(${isQueryExists}),
    options
  );
  return { ...response, list${capitalTag}: response?.data?.data ?? [] };
};
`;
  }
  else if (method === 'get' && dynamicSegments.length > 0) {
    const params = dynamicSegments.join(', ');
    const paramsBoolean = dynamicSegments.map((param) => `Boolean(${param})`).join(' && ');
    const isList = !isRawResponse && (responseType.toLowerCase().includes('list') || summary.toLowerCase().includes('list'));
    const returnKey = isRawResponse ? `data${capitalTag}` : isList ? `list${capitalTag}` : `detail${capitalTag}`;
    const returnValue = isRawResponse ? 'response?.data' : 'response?.data?.data';
    const defaultReturnValue = isList ? '[]' : 'undefined';

    if (queryParamTypes) {
      hookFunction += `
export const ${summary} = (${dynamicParams}, query: { ${queryParamTypes} }, options?: TQueryOptions) => {
  const response = useAppQuery<${responseType}>(
    ['${tag}', '${toKebabCase(summary)}', ${params}, query],
    () => ${fnName}(${params}, query),
    { enabled: ${paramsBoolean}, ...options  }
  );
  return { ...response, ${returnKey}: ${returnValue} ?? ${defaultReturnValue} };
};
`;
    } else {
      hookFunction += `
export const ${summary} = (${dynamicParams}, options?: TQueryOptions) => {
  const response = useAppQuery<${responseType}>(
    ['${tag}', '${toKebabCase(summary)}', ${params}],
    () => ${fnName}(${params}),
    { enabled: ${paramsBoolean}, ...options  }
  );
  return { ...response, ${returnKey}: ${returnValue} ?? ${defaultReturnValue} };
};
`;
    }
  } 
  else if (method === 'get') {
    const isList = !isRawResponse && (responseType.toLowerCase().includes('list') || summary.toLowerCase().includes('list'));
    const returnKey = isRawResponse ? `data${capitalTag}` : isList ? `list${capitalTag}` : `detail${capitalTag}`;
    const returnValue = isRawResponse ? 'response?.data' : 'response?.data?.data';
    const defaultReturnValue = isList ? '[]' : 'undefined';

    hookFunction += `
export const ${summary} = (${queryParamTypes ? `query: { ${queryParamTypes} }, ` : ''}options?: TQueryOptions) => {
  const response = useAppQuery<${responseType}>(
    ['${tag}', '${toKebabCase(summary)}', ${isQueryExists}],
    () => ${fnName}(${isQueryExists}),
    options
  );
  return { ...response, ${returnKey}: ${returnValue} ?? ${defaultReturnValue} };
};
`;
  } else if (method === 'post' && !hasRequestBody) {
    const params = dynamicSegments.join(', ');
    hookFunction += `
export const ${summary} = (${dynamicParams ? `${dynamicParams}, ` : ''}options?: TMutationOptions) => {
  return useAppMutation(
    () => ${fnName}(${params}),
    { toastError: "failed/submit", toastSuccess: "success/submit", ...options  }
  );
};
`;
  } else if (method === 'post' && dynamicSegments.length > 0) {
    const params = dynamicSegments.length > 0 ? dynamicSegments.map((param) => `${param}`).join(', ') : '';
    const templateValue = dynamicSegments.length > 0 ? `(${params}, value)` : '(value)';
    hookFunction += `
export const ${summary} = (${dynamicParams ? `${dynamicParams}, ` : ''}options?: TMutationOptions) => {
  return useAppMutation(
    (value: ${dynamicType}) => ${fnName}(${dynamicParams ? `${params}, value` : 'value'}),
    { toastError: "failed/submit", toastSuccess: "success/submit", ...options  }
  );
};
`;
  }
  else if (method === 'post') {
    const params = dynamicSegments.length > 0 ? dynamicSegments.map((param) => `value.${param}`).join(', ') : '';
    const templateValue = dynamicSegments.length > 0 ? `(${params}, value)` : '(value)';
    hookFunction += `
export const ${summary} = (options?: TMutationOptions) => {
  return useAppMutation(
    (value: ${dynamicType}) => ${fnName}${templateValue},
    { toastError: "failed/submit", toastSuccess: "success/submit", ...options  }
  );
};
`;
  }
  else if (['patch', 'put'].includes(method)) {
    const params = dynamicSegments.join(', ');
    hookFunction += `
export const ${summary} = (${dynamicParams ? `${dynamicParams}, ` : ''}options?: TMutationOptions) => {
  return useAppMutation(
    (value: ${dynamicType}) => ${fnName}(${dynamicParams ? `${params}, value` : 'value'}),
    { toastError: "failed/update", toastSuccess: "success/update", ...options  }
  );
};
`;
  } else if (method === 'delete') {
    const params = dynamicSegments.join(', ');
    const callArgs = [params, queryParamTypes ? 'query' : ''].filter(Boolean).join(', ');
    const hookArgs = [dynamicParams, queryParamTypes ? `query: { ${queryParamTypes} }` : '', 'options?: TMutationOptions']
      .filter(Boolean)
      .join(', ');
    hookFunction += `
export const ${summary} = (${hookArgs}) => {
  return useAppMutation(
    () => ${fnName}(${callArgs}),
    { toastError: "failed/delete", toastSuccess: "success/delete", ...options  }
  );
};
`;
  }

  return hookFunction;
}
