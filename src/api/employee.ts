import { http } from './request'
import type { Employee, EmployeeQuery, PageResult } from '@/types/employee'

/** 分页查询 */
export function getEmployeeList(params: EmployeeQuery) {
  // 去掉空值，避免后端收到 status= 这种非法参数
  const query = {
    keyword: params.keyword || undefined,
    department: params.department || undefined,
    status: params.status === '' ? undefined : params.status,
    page: params.page,
    pageSize: params.pageSize,
  }
  return http.get<PageResult<Employee>>('/employees', query)
}

/** 新增 */
export function createEmployee(data: Omit<Employee, 'id'>) {
  return http.post<Employee>('/employees', data)
}

/** 修改 */
export function updateEmployee(id: number, data: Omit<Employee, 'id'>) {
  return http.put<void>(`/employees/${id}`, data)
}

/** 删除 */
export function deleteEmployee(id: number) {
  return http.delete<void>(`/employees/${id}`)
}