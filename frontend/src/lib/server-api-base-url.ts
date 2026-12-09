const defaultApiUrl =
  process.env.NODE_ENV === 'development'
    ? 'http://127.0.0.1:4000/api/'
    : 'https://api.smartmosqueai.com/api/';

export const API_BACKEND_URL = (
  process.env.API_BACKEND_URL || defaultApiUrl
).replace(/\/?$/, '/');
