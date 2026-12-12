import axios from 'axios'
import type { AxiosInstance, AxiosRequestConfig } from 'axios'
import { ElMessage } from 'element-plus'

/**
 * 后端统一返回结构
 * 这个约定要和你未来写的 NestJS 保持一致
 */
export interface ApiResult<T = unknown> {
  code: number
  message: string
  data: T
}

// 创建实例：baseURL 让所有请求自动带上 /api 前缀
const instance: AxiosInstance = axios.create({
  baseURL: '/api',
  timeout: 10000,
})

// 请求拦截器：以后加 token 就写这里
instance.interceptors.request.use(
  (config) => {
    // const token = localStorage.getItem('token')
    // if (token) {
    //   config.headers.Authorization = `Bearer ${token}`
    // }
    return config
  },
  (error) => Promise.reject(error),
)

// 响应拦截器：统一判断业务状态码，失败时统一提示
instance.interceptors.response.use(
  (response) => {
    const res = response.data as ApiResult
    if (res.code !== 0) {
      ElMessage.error(res.message || '请求失败')
      return Promise.reject(new Error(res.message || '请求失败'))
    }
    return response
  },
  (error) => {
    // 网络错误、超时、4xx、5xx 都会走到这里
    ElMessage.error(error.message || '网络异常')
    return Promise.reject(error)
  },
)

/**
 * 统一拆包：对外只暴露业务数据，调用方不用关心 code/message
 */
function request<T>(config: AxiosRequestConfig): Promise<T> {
  return instance.request<ApiResult<T>>(config).then((res) => res.data.data)
}

export const http = {
  get: <T>(url: string, params?: object) => request<T>({ url, method: 'GET', params }),
  post: <T>(url: string, data?: unknown) => request<T>({ url, method: 'POST', data }),
  put: <T>(url: string, data?: unknown) => request<T>({ url, method: 'PUT', data }),
  delete: <T>(url: string) => request<T>({ url, method: 'DELETE' }),
}

export default instance