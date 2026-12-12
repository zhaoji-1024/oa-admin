/** 在职状态：1 在职，0 离职 */
export type EmployeeStatus = 0 | 1

/** 性别 */
export type Gender = 'male' | 'female'

/** 员工实体 */
export interface Employee {
  id: number
  name: string
  gender: Gender
  phone: string
  email: string
  department: string
  position: string
  status: EmployeeStatus
  joinDate: string
  createdAt?: string
  updatedAt?: string
}

/** 列表查询参数 */
export interface EmployeeQuery {
  keyword?: string
  department?: string
  status?: EmployeeStatus | ''
  page: number
  pageSize: number
}

/** 分页返回结构 */
export interface PageResult<T> {
  list: T[]
  total: number
}