export async function apiRequest<T>(
  url: string,
  options: {
    method?: string;
    token?: string;
    body?: unknown;
  } = {}
): Promise<{ ok: boolean; status: number; data: T | null; error?: string }> {
  const headers: Record<string, string> = {
    'X-Requested-With': 'ArsipHub',
  };
  if (options.token) {
    headers.Authorization = `Bearer ${options.token}`;
  }
  if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }

  try {
    const resp = await fetch(url, {
      method: options.method || 'GET',
      credentials: 'include',
      headers,
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
    });

    const parsed = await resp.json().catch(() => null);
    if (!resp.ok) {
      const errorMsg =
        parsed && typeof parsed === 'object' && 'error' in parsed && typeof parsed.error === 'string'
          ? parsed.error
          : `Permintaan gagal dengan kode ${resp.status}.`;
      return { ok: false, status: resp.status, data: parsed as T | null, error: errorMsg };
    }
    return { ok: true, status: resp.status, data: parsed as T };
  } catch {
    return {
      ok: false,
      status: 0,
      data: null,
      error: 'Gagal terhubung ke server ArsipHub. Periksa koneksi jaringan Anda dan coba lagi.',
    };
  }
}
