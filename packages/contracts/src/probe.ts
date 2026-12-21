export async function probe(signal: AbortSignal, path: string, status: string): Promise<boolean> {
  try {
    const response = await fetch(path, {
      cache: 'no-store',
      signal,
      redirect: 'error',
      credentials: 'omit',
    });
    if (response.status !== 200) return false;
    const data: unknown = await response.json();
    return (
      data !== null &&
      typeof data === 'object' &&
      'status' in data &&
      Object.keys(data).length === 1 &&
      data.status === status
    );
  } catch {
    return false;
  }
}
