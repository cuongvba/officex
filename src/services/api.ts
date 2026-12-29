const API_BASE = (import.meta.env.VITE_API_URL as string | undefined)?.replace(/\/+$/, '') || '';

const api = {
  async post<T = unknown>(
    path: string,
    body?: unknown,
    config?: { responseType?: 'blob' | 'json'; headers?: Record<string, string> },
  ): Promise<{ data: T }> {
    if (!API_BASE) {
      throw new Error('Offline standalone mode: cấu hình VITE_API_URL để dùng tính năng máy chủ.');
    }
    const isForm = body instanceof FormData;
    const res = await fetch(`${API_BASE}${path}`, {
      method: 'POST',
      headers: isForm ? undefined : { 'Content-Type': 'application/json' },
      body: isForm ? body : JSON.stringify(body),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = config?.responseType === 'blob' ? await res.blob() : await res.json();
    return { data: data as T };
  },
};

export default api;
