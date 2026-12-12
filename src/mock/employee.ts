import Mock from 'mockjs'
import type { Employee, EmployeeStatus } from '@/types/employee'

// 模拟数据库
let employees: Employee[] = [
  { id: 1, name: '张三', gender: 'male', phone: '13800000001', email: 'zhangsan@example.com', department: '技术部', position: '前端工程师', status: 1, joinDate: '2023-03-01' },
  { id: 2, name: '李四', gender: 'female', phone: '13800000002', email: 'lisi@example.com', department: '产品部', position: '产品经理', status: 1, joinDate: '2023-05-12' },
  { id: 3, name: '王五', gender: 'male', phone: '13800000003', email: 'wangwu@example.com', department: '技术部', position: '后端工程师', status: 1, joinDate: '2022-11-20' },
  { id: 4, name: '赵六', gender: 'female', phone: '13800000004', email: 'zhaoliu@example.com', department: '人事部', position: 'HR', status: 1, joinDate: '2024-01-08' },
  { id: 5, name: '孙七', gender: 'male', phone: '13800000005', email: 'sunqi@example.com', department: '财务部', position: '会计', status: 0, joinDate: '2021-07-15' },
  { id: 6, name: '周八', gender: 'female', phone: '13800000006', email: 'zhouba@example.com', department: '技术部', position: '测试工程师', status: 1, joinDate: '2024-03-22' },
  { id: 7, name: '吴九', gender: 'male', phone: '13800000007', email: 'wujiu@example.com', department: '产品部', position: 'UI 设计师', status: 1, joinDate: '2023-09-04' },
  { id: 8, name: '郑十', gender: 'female', phone: '13800000008', email: 'zhengshi@example.com', department: '人事部', position: '招聘专员', status: 0, joinDate: '2022-02-18' },
]

let nextId = employees.length + 1

// 统一响应包装
function ok<T>(data: T) {
  return { code: 0, message: 'ok', data }
}

// 从 url 里解析查询参数
function parseQuery(url: string) {
  const query = url.split('?')[1] ?? ''
  return new URLSearchParams(query)
}

// 从 url 末尾取 id，例如 /api/employees/3
function getIdFromUrl(url: string) {
  return Number(url.split('/').pop())
}

// ---------- 分页查询 ----------
Mock.mock(/\/api\/employees(\?.*)?$/, 'get', (options) => {
  const params = parseQuery(options.url)
  const keyword = params.get('keyword') ?? ''
  const department = params.get('department') ?? ''
  const status = params.get('status') ?? ''
  const page = Number(params.get('page') ?? 1)
  const pageSize = Number(params.get('pageSize') ?? 10)

  const filtered = employees.filter((item) => {
    const matchKeyword = !keyword || item.name.includes(keyword) || item.phone.includes(keyword)
    const matchDepartment = !department || item.department === department
    const matchStatus = status === '' || item.status === Number(status)
    return matchKeyword && matchDepartment && matchStatus
  })

  const start = (page - 1) * pageSize
  return ok({
    list: filtered.slice(start, start + pageSize),
    total: filtered.length,
  })
})

// ---------- 新增 ----------
Mock.mock('/api/employees', 'post', (options) => {
  const data = JSON.parse(options.body) as Omit<Employee, 'id'>
  const employee: Employee = { ...data, id: nextId++ }
  employees.unshift(employee)
  return ok(employee)
})

// ---------- 修改 ----------
Mock.mock(/\/api\/employees\/\d+$/, 'put', (options) => {
  const id = getIdFromUrl(options.url)
  const data = JSON.parse(options.body) as Omit<Employee, 'id'>
  const index = employees.findIndex((item) => item.id === id)
  if (index === -1) {
    return { code: 404, message: '员工不存在', data: null }
  }
  employees[index] = { ...data, id }
  return ok(null)
})

// ---------- 删除 ----------
Mock.mock(/\/api\/employees\/\d+$/, 'delete', (options) => {
  const id = getIdFromUrl(options.url)
  employees = employees.filter((item) => item.id !== id)
  return ok(null)
})