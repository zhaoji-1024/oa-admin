import type { Employee, EmployeeQuery, PageResult } from '@/types/employee'

// 模拟数据库：先用内存数组。
// 后面接后端时，把下面的函数体换成 axios 请求即可，函数签名不用变。
let employees: Employee[] = [
  { id: 1, name: '张三-CICD', gender: 'male', phone: '13800000001', email: 'zhangsan@example.com', department: '技术部', position: '前端工程师', status: 1, joinDate: '2023-03-01' },
  { id: 2, name: '李四', gender: 'female', phone: '13800000002', email: 'lisi@example.com', department: '产品部', position: '产品经理', status: 1, joinDate: '2023-05-12' },
  { id: 3, name: '王五', gender: 'male', phone: '13800000003', email: 'wangwu@example.com', department: '技术部', position: '后端工程师', status: 1, joinDate: '2022-11-20' },
  { id: 4, name: '赵六', gender: 'female', phone: '13800000004', email: 'zhaoliu@example.com', department: '人事部', position: 'HR', status: 1, joinDate: '2024-01-08' },
  { id: 5, name: '孙七', gender: 'male', phone: '13800000005', email: 'sunqi@example.com', department: '财务部', position: '会计', status: 0, joinDate: '2021-07-15' },
  { id: 6, name: '周八', gender: 'female', phone: '13800000006', email: 'zhouba@example.com', department: '技术部', position: '测试工程师', status: 1, joinDate: '2024-03-22' },
  { id: 7, name: '吴九', gender: 'male', phone: '13800000007', email: 'wujiu@example.com', department: '产品部', position: 'UI 设计师', status: 1, joinDate: '2023-09-04' },
  { id: 8, name: '郑十', gender: 'female', phone: '13800000008', email: 'zhengshi@example.com', department: '人事部', position: '招聘专员', status: 0, joinDate: '2022-02-18' },
  { id: 9, name: '陈一', gender: 'male', phone: '13800000009', email: 'chenyi@example.com', department: '技术部', position: '运维工程师', status: 1, joinDate: '2024-06-11' },
  { id: 10, name: '林二', gender: 'female', phone: '13800000010', email: 'liner@example.com', department: '财务部', position: '出纳', status: 1, joinDate: '2023-12-01' },
]

// 模拟自增主键
let nextId = employees.length + 1

// 模拟网络延迟，这样表格的 loading 效果才看得到
const delay = (ms = 300) => new Promise((resolve) => setTimeout(resolve, ms))

/** 分页查询 */
export async function getEmployeeList(params: EmployeeQuery): Promise<PageResult<Employee>> {
  await delay()

  const { keyword = '', department = '', status = '', page, pageSize } = params

  // 1. 先过滤
  const filtered = employees.filter((item) => {
    const matchKeyword = !keyword || item.name.includes(keyword) || item.phone.includes(keyword)
    const matchDepartment = !department || item.department === department
    const matchStatus = status === '' || item.status === status
    return matchKeyword && matchDepartment && matchStatus
  })

  // 2. 再分页
  const start = (page - 1) * pageSize
  return {
    list: filtered.slice(start, start + pageSize),
    total: filtered.length,
  }
}

/** 新增 */
export async function createEmployee(data: Omit<Employee, 'id'>): Promise<Employee> {
  await delay()
  const employee: Employee = { ...data, id: nextId++ }
  employees.unshift(employee)
  return employee
}

/** 修改 */
export async function updateEmployee(id: number, data: Omit<Employee, 'id'>): Promise<void> {
  await delay()
  const index = employees.findIndex((item) => item.id === id)
  if (index === -1) throw new Error('员工不存在')
  employees[index] = { ...data, id }
}

/** 删除 */
export async function deleteEmployee(id: number): Promise<void> {
  await delay()
  employees = employees.filter((item) => item.id !== id)
}