import { http } from './request'
import type { Employee, EmployeeQuery, PageResult } from '@/types/employee'

/** 分页查询 */
export function getEmployeeList(params: EmployeeQuery) {
  return http.get<PageResult<Employee>>('/employees', params)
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