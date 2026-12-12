import { http } from './request'
import type { Employee, EmployeeQuery, PageResult } from '@/types/employee'

/** 提交前清洗：空邮箱不传，避免后端 @IsEmail 校验空字符串 */
function normalize(dto: Omit<Employee, 'id'>) {
  const email = dto.email?.trim() ?? ''
  return {
    ...dto,
    email: email ? email : undefined,
  }
}

export function getEmployeeList(params: EmployeeQuery) {
  const query = {
    keyword: params.keyword?.trim() || undefined,
    department: params.department || undefined,
    // 注意：status 可能是 0，不能用 || 判断
    status: params.status === '' ? undefined : params.status,
    page: params.page,
    pageSize: params.pageSize,
  }
  return http.get<PageResult<Employee>>('/employees', query)
}

export function createEmployee(data: Omit<Employee, 'id'>) {
  return http.post<Employee>('/employees', normalize(data))
}

export function updateEmployee(id: number, data: Omit<Employee, 'id'>) {
  return http.put<void>(`/employees/${id}`, normalize(data))
}

export function deleteEmployee(id: number) {
  return http.delete<void>(`/employees/${id}`)
}