/** Addresses only the end-to-end tests use, so they never reach a running development app. */
const HOST = '127.0.0.1'
export const API_PORT = 8100
export const APP_PORT = 5180
export const APP_URL = `http://${HOST}:${String(APP_PORT)}`
export const API_URL = `http://${HOST}:${String(API_PORT)}`
export const API_V1_URL = `${API_URL}/api/v1`
export { HOST }
