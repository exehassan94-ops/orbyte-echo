export async function requestIdentity<T extends 'Session' | 'Accepted'>(
  path: string,
  body: object,
  result: T,
  signal: AbortSignal,
  bearer?: string,
): Promise<T extends 'Session' ? { accessToken: string } : { status: 'ok' }> {
  const response = await fetch(path, {
    method: 'POST',
    cache: 'no-store',
    redirect: 'error',
    credentials: 'omit',
    signal,
    headers: {
      'Content-Type': 'application/json',
      ...(bearer !== undefined ? { Authorization: 'Bearer ' + bearer } : {}),
    },
    body: JSON.stringify(body),
  });
  if (response.status !== 200)
    throw Object.assign(new Error('Identity request failed'), { status: response.status });
  const data: unknown = await response.json();
  if (
    data === null ||
    typeof data !== 'object' ||
    Object.keys(data).length !== 1 ||
    (result === 'Session'
      ? !(
          'accessToken' in data &&
          typeof data.accessToken === 'string' &&
          /^[A-Za-z0-9_-]{43}$/.test(data.accessToken)
        )
      : !('status' in data && data.status === 'ok'))
  )
    throw new Error('Invalid identity response');
  return data as T extends 'Session' ? { accessToken: string } : { status: 'ok' };
}
