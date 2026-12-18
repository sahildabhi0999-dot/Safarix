const DEFAULT_API_BASE_URL = 'http://127.0.0.1:5000/api/v1';

export const API_BASE_URL =
  (typeof import.meta !== 'undefined' && import.meta.env && import.meta.env.VITE_API_BASE_URL) ||
  DEFAULT_API_BASE_URL;

class ApiClient {
  constructor(baseUrl = API_BASE_URL) {
    this.baseUrl = baseUrl.replace(/\/+$/, '');
  }

  getToken(endpoint = '') {
    try {
      const path = String(endpoint).replace(/^https?:\/\/[^/]+/, '');
      if (path.includes('/auth/conductor/') || path.includes('/conductor/')) {
        return localStorage.getItem('gsrtc_conductor_token') || localStorage.getItem('gsrtc_local_conductor_token') || null;
      }
      if (path.includes('/auth/') || path.includes('/users/')) {
        return localStorage.getItem('gsrtc_token') || null;
      }
      return (
        localStorage.getItem('gsrtc_token') ||
        localStorage.getItem('gsrtc_conductor_token') ||
        localStorage.getItem('gsrtc_local_conductor_token') ||
        null
      );
    } catch {
      return null;
    }
  }

  async request(endpoint, options = {}) {
    const url = endpoint.startsWith('http')
      ? endpoint
      : `${this.baseUrl}/${endpoint.replace(/^\/+/, '')}`;

    const headers = {
      Accept: 'application/json',
      ...options.headers,
    };

    const token = options.token || this.getToken(endpoint);
    if (token) {
      headers['Authorization'] = `Bearer ${token}`;
    }

    let body = options.body;
    if (body && typeof body === 'object' && !(body instanceof FormData)) {
      headers['Content-Type'] = 'application/json';
      body = JSON.stringify(body);
    }

    try {
      const response = await fetch(url, {
        ...options,
        headers,
        body,
      });

      const contentType = response.headers.get('content-type') || '';
      let data = null;
      if (contentType.includes('application/json')) {
        data = await response.json().catch(() => null);
      } else {
        const text = await response.text().catch(() => '');
        data = text ? { message: text } : null;
      }

      if (!response.ok) {
        const error = new Error(
          (data && (data.message || data.error)) || `HTTP ${response.status}: Request failed`
        );
        error.status = response.status;
        error.data = data;
        error.field = data?.field;
        error.errors = data?.errors;
        throw error;
      }

      return data;
    } catch (err) {
      if (!err.status) {
        // Network or fetch failure
        err.isNetworkError = true;
      }
      throw err;
    }
  }

  get(endpoint, options = {}) {
    return this.request(endpoint, { ...options, method: 'GET' });
  }

  post(endpoint, body, options = {}) {
    return this.request(endpoint, { ...options, method: 'POST', body });
  }

  put(endpoint, body, options = {}) {
    return this.request(endpoint, { ...options, method: 'PUT', body });
  }

  delete(endpoint, options = {}) {
    return this.request(endpoint, { ...options, method: 'DELETE' });
  }
}

export const apiClient = new ApiClient();
export default apiClient;
