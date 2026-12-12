<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import type { FormInstance, FormRules } from 'element-plus'
import { createEmployee, getEmployeeList, updateEmployee, deleteEmployee } from '../../api/employee'
import type { Employee, EmployeeStatus } from '../../types/employee'

// 部门选项，后面可以改成从接口获取
const departments = ['技术部', '产品部', '人事部', '财务部']

// ---------- 列表状态 ----------
const loading = ref(false)
const list = ref<Employee[]>([])
const total = ref(0)

// 查询条件：用 reactive 包起来，模板里可以直接 v-model 绑定
const query = reactive({
  keyword: '',
  department: '',
  status: '' as EmployeeStatus | '',
  page: 1,
  pageSize: 5,
})

// ---------- 核心方法 ----------
async function fetchList() {
  loading.value = true
  try {
    const res = await getEmployeeList(query)
    list.value = res.list
    total.value = res.total
  } catch {
    // 提示已由拦截器处理；这里保证列表回到空状态，而不是留着旧数据
    list.value = []
    total.value = 0
  } finally {
    loading.value = false
  }
}

function handleSearch() {
  // 搜索时必须回到第一页，否则可能停在超出范围的空页
  query.page = 1
  fetchList()
}

function handleReset() {
  query.keyword = ''
  query.department = ''
  query.status = ''
  query.page = 1
  fetchList()
}

function handleSizeChange(size: number) {
  query.pageSize = size
  query.page = 1
  fetchList()
}

function handlePageChange(page: number) {
  query.page = page
  fetchList()
}

// 组件挂载后加载第一页
onMounted(fetchList)

// ---------- 弹窗表单 ----------
type EmployeeForm = Omit<Employee, 'id'>

const dialogVisible = ref(false)
const submitting = ref(false)
const editingId = ref<number | null>(null)
const formRef = ref<FormInstance>()

// 是否处于编辑模式：有 id 就是编辑，没有就是新增
const isEdit = computed(() => editingId.value !== null)

function createEmptyForm(): EmployeeForm {
  return {
    name: '',
    gender: 'male',
    phone: '',
    email: '',
    department: '',
    position: '',
    status: 1,
    joinDate: '',
  }
}

const form = reactive<EmployeeForm>(createEmptyForm())

// 校验规则
const rules: FormRules = {
  name: [{ required: true, message: '请输入姓名', trigger: 'blur' }],
  phone: [
    { required: true, message: '请输入手机号', trigger: 'blur' },
    { pattern: /^1[3-9]\d{9}$/, message: '手机号格式不正确', trigger: 'blur' },
  ],
  email: [{ type: 'email', message: '邮箱格式不正确', trigger: 'blur' }],
  department: [{ required: true, message: '请选择部门', trigger: 'change' }],
  position: [{ required: true, message: '请输入职位', trigger: 'blur' }],
  joinDate: [{ required: true, message: '请选择入职日期', trigger: 'change' }],
}

function openCreate() {
  editingId.value = null
  Object.assign(form, createEmptyForm())
  dialogVisible.value = true
}

function openEdit(row: Employee) {
  editingId.value = row.id
  // 只取表单需要的字段，避免把 id 也写进表单
  Object.assign(form, {
    name: row.name,
    gender: row.gender,
    phone: row.phone,
    email: row.email,
    department: row.department,
    position: row.position,
    status: row.status,
    joinDate: row.joinDate,
  })
  dialogVisible.value = true
}

// 弹窗关闭动画结束后执行，清空表单和校验状态
function resetForm() {
  formRef.value?.clearValidate()
  Object.assign(form, createEmptyForm())
  editingId.value = null
}

async function handleSubmit() {
  if (!formRef.value) return

  // validate() 校验不通过时会 reject，用 catch 转成 false
  const valid = await formRef.value.validate().catch(() => false)
  if (!valid) return

  submitting.value = true
  try {
    if (isEdit.value && editingId.value !== null) {
      await updateEmployee(editingId.value, { ...form })
      ElMessage.success('修改成功')
    } else {
      await createEmployee({ ...form })
      ElMessage.success('新增成功')
    }
    dialogVisible.value = false
    fetchList()
  } finally {
    submitting.value = false
  }
}

async function handleDelete(row: Employee) {
  try {
    await ElMessageBox.confirm(`确定删除员工「${row.name}」吗？`, '提示', {
      type: 'warning',
      confirmButtonText: '删除',
      cancelButtonText: '取消',
    })
  } catch {
    return
  }
  try {
    await deleteEmployee(row.id)
    ElMessage.success('删除成功')
    // 当前页只剩这一条且不是第一页时，删完要回上一页，否则停在空页
    if (list.value.length === 1 && query.page > 1) {
      query.page -= 1
    }
    fetchList()
  } catch { }
}

</script>

<template>
  <el-card>
    <!-- 搜索区 -->
    <el-form :inline="true" :model="query" class="search-form">
      <el-form-item label="关键字">
        <el-input v-model="query.keyword" placeholder="姓名 / 手机号" clearable style="width: 180px"
          @keyup.enter="handleSearch" />
      </el-form-item>

      <el-form-item label="部门">
        <el-select v-model="query.department" placeholder="全部" clearable style="width: 140px">
          <el-option v-for="item in departments" :key="item" :label="item" :value="item" />
        </el-select>
      </el-form-item>

      <el-form-item label="状态">
        <el-select v-model="query.status" placeholder="全部" clearable style="width: 120px">
          <el-option label="在职" :value="1" />
          <el-option label="离职" :value="0" />
        </el-select>
      </el-form-item>

      <el-form-item>
        <el-button type="primary" @click="handleSearch">查询</el-button>
        <el-button @click="handleReset">重置</el-button>
      </el-form-item>

      <!-- 工具栏 -->
      <div class="toolbar">
        <el-button type="primary" @click="openCreate">新增员工</el-button>
      </div>
    </el-form>

    <!-- 表格 -->
    <el-table v-loading="loading" :data="list" border stripe>
      <el-table-column prop="name" label="姓名" width="100" />
      <el-table-column label="性别" width="80">
        <template #default="{ row }">
          {{ row.gender === 'male' ? '男' : '女' }}
        </template>
      </el-table-column>
      <el-table-column prop="phone" label="手机号" width="140" />
      <el-table-column prop="department" label="部门" width="110" />
      <el-table-column prop="position" label="职位" width="140" />
      <el-table-column prop="joinDate" label="入职日期" width="120" />
      <el-table-column label="状态" width="90">
        <template #default="{ row }">
          <el-tag :type="row.status === 1 ? 'success' : 'info'">
            {{ row.status === 1 ? '在职' : '离职' }}
          </el-tag>
        </template>
      </el-table-column>
      <el-table-column label="操作" width="140" fixed="right">
        <template #default="{ row }">
          <el-button link type="primary" @click="openEdit(row)">编辑</el-button>
          <el-button link type="danger" @click="handleDelete(row)">删除</el-button>
        </template>
      </el-table-column>
    </el-table>

    <!-- 分页 -->
    <el-pagination class="pagination" :current-page="query.page" :page-size="query.pageSize" :page-sizes="[5, 10, 50]"
      :total="total" layout="total, sizes, prev, pager, next" @size-change="handleSizeChange"
      @current-change="handlePageChange" />

    <!-- 新增 / 编辑弹窗 -->
    <el-dialog v-model="dialogVisible" :title="isEdit ? '编辑员工' : '新增员工'" width="520px" @closed="resetForm">
      <el-form ref="formRef" :model="form" :rules="rules" label-width="90px">
        <el-form-item label="姓名" prop="name">
          <el-input v-model="form.name" placeholder="请输入姓名" />
        </el-form-item>

        <el-form-item label="性别" prop="gender">
          <el-radio-group v-model="form.gender">
            <el-radio value="male">男</el-radio>
            <el-radio value="female">女</el-radio>
          </el-radio-group>
        </el-form-item>

        <el-form-item label="手机号" prop="phone">
          <el-input v-model="form.phone" placeholder="请输入手机号" />
        </el-form-item>

        <el-form-item label="邮箱" prop="email">
          <el-input v-model="form.email" placeholder="请输入邮箱" />
        </el-form-item>

        <el-form-item label="部门" prop="department">
          <el-select v-model="form.department" placeholder="请选择部门" style="width: 100%">
            <el-option v-for="item in departments" :key="item" :label="item" :value="item" />
          </el-select>
        </el-form-item>

        <el-form-item label="职位" prop="position">
          <el-input v-model="form.position" placeholder="请输入职位" />
        </el-form-item>

        <el-form-item label="入职日期" prop="joinDate">
          <el-date-picker v-model="form.joinDate" type="date" value-format="YYYY-MM-DD" placeholder="请选择日期"
            style="width: 100%" />
        </el-form-item>

        <el-form-item label="状态" prop="status">
          <el-radio-group v-model="form.status">
            <el-radio :value="1">在职</el-radio>
            <el-radio :value="0">离职</el-radio>
          </el-radio-group>
        </el-form-item>
      </el-form>

      <template #footer>
        <el-button @click="dialogVisible = false">取消</el-button>
        <el-button type="primary" :loading="submitting" @click="handleSubmit">
          确定
        </el-button>
      </template>
    </el-dialog>
  </el-card>
</template>

<style scoped lang="less">
.search-form {
  margin-bottom: 4px;
}

.pagination {
  display: flex;
  justify-content: flex-end;
  margin-top: 16px;
}

.toolbar {
  margin-bottom: 12px;
}
</style>