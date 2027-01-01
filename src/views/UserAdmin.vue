<template>
  <div class="user-admin-page">
    <div class="page-header">
      <div>
        <h2>账号管理</h2>
        <p>创建登录账号、停用离职账号、调整系统角色与重置密码</p>
      </div>
      <el-button type="primary" @click="openCreate">
        <el-icon :size="16"><Plus /></el-icon>
        <span>新建账号</span>
      </el-button>
    </div>

    <div class="toolbar">
      <el-input
        v-model="filters.keyword"
        placeholder="搜索用户名或邮箱"
        clearable
        class="search-input"
        @keyup.enter="handleSearch"
      />
      <el-select v-model="filters.role" placeholder="系统角色" clearable class="filter-select">
        <el-option label="管理员" value="ADMIN" />
        <el-option label="普通用户" value="USER" />
      </el-select>
      <el-select v-model="filters.status" placeholder="账号状态" clearable class="filter-select">
        <el-option label="启用" value="active" />
        <el-option label="停用" value="disabled" />
      </el-select>
      <el-button type="primary" @click="handleSearch">查询</el-button>
      <el-button @click="handleReset">重置</el-button>
    </div>

    <div class="table-card">
      <el-table :data="rows" v-loading="loading" style="width: 100%">
        <el-table-column prop="username" label="用户名" min-width="160">
          <template #default="{ row }">
            <span class="username">
              {{ row.username }}
              <el-tag v-if="row.id === currentUserId" size="small" type="info">我</el-tag>
            </span>
          </template>
        </el-table-column>
        <el-table-column prop="email" label="邮箱" min-width="200">
          <template #default="{ row }">{{ row.email || '-' }}</template>
        </el-table-column>
        <el-table-column label="系统角色" width="120" align="center">
          <template #default="{ row }">
            <el-tag :type="row.role === 'ADMIN' ? 'danger' : 'info'" size="small" effect="light">
              {{ row.role === 'ADMIN' ? '系统管理员' : '普通用户' }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="状态" width="100" align="center">
          <template #default="{ row }">
            <el-tag :type="row.status === 'active' ? 'success' : 'info'" size="small" effect="light">
              {{ row.status === 'active' ? '启用' : '停用' }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column prop="kbCount" label="所属知识库" width="110" align="center" />
        <el-table-column label="创建时间" width="180">
          <template #default="{ row }">{{ formatTime(row.createTime) }}</template>
        </el-table-column>
        <el-table-column label="操作" width="230" align="center">
          <template #default="{ row }">
            <template v-if="row.id !== currentUserId">
              <el-button link type="primary" size="small" @click="openReset(row)">重置密码</el-button>
              <el-button link type="primary" size="small" @click="openRole(row)">
                {{ row.role === 'ADMIN' ? '设为用户' : '设为管理员' }}
              </el-button>
              <el-button
                link
                :type="row.status === 'active' ? 'danger' : 'success'"
                size="small"
                @click="toggleStatus(row)"
              >
                {{ row.status === 'active' ? '停用' : '启用' }}
              </el-button>
            </template>
            <span v-else class="self-hint">当前账号</span>
          </template>
        </el-table-column>
      </el-table>

      <div class="pagination-wrapper">
        <el-pagination
          v-model:current-page="page"
          v-model:page-size="size"
          :total="total"
          :page-sizes="[10, 20, 50]"
          layout="total, sizes, prev, pager, next"
          @current-change="fetchList"
          @size-change="handleSearch"
        />
      </div>
    </div>

    <!-- 新建账号 -->
    <el-dialog v-model="createVisible" title="新建账号" width="480px" :close-on-click-modal="false" destroy-on-close>
      <el-form ref="createFormRef" :model="createForm" :rules="createRules" label-width="90px">
        <el-form-item label="用户名" prop="username">
          <el-input v-model="createForm.username" placeholder="3-50 个字符" maxlength="50" show-word-limit />
        </el-form-item>
        <el-form-item label="初始密码" prop="password">
          <el-input v-model="createForm.password" type="password" show-password placeholder="至少 8 位，含字母和数字" />
        </el-form-item>
        <el-form-item label="邮箱" prop="email">
          <el-input v-model="createForm.email" placeholder="选填" />
        </el-form-item>
        <el-form-item label="系统角色" prop="role">
          <el-radio-group v-model="createForm.role">
            <el-radio value="USER">普通用户</el-radio>
            <el-radio value="ADMIN">系统管理员</el-radio>
          </el-radio-group>
        </el-form-item>
        <el-form-item label="默认知识库" prop="defaultKbId">
          <el-select
            v-model="createForm.defaultKbId"
            clearable
            filterable
            placeholder="不加入知识库（可选）"
            style="width: 100%"
          >
            <el-option v-for="kb in kbOptions" :key="kb.id" :label="kb.name" :value="kb.id" />
          </el-select>
          <div class="form-hint">选中后新账号会以「只读」身份加入该库</div>
        </el-form-item>
      </el-form>
      <template #footer>
        <div class="dialog-footer">
          <el-button @click="createVisible = false">取消</el-button>
          <el-button type="primary" :loading="submitting" @click="submitCreate">确认创建</el-button>
        </div>
      </template>
    </el-dialog>

    <!-- 重置密码 -->
    <el-dialog v-model="resetVisible" title="重置密码" width="420px" :close-on-click-modal="false" destroy-on-close>
      <el-form ref="resetFormRef" :model="resetForm" :rules="resetRules" label-width="90px">
        <el-form-item label="账号">
          <span>{{ resetForm.username }}</span>
        </el-form-item>
        <el-form-item label="新密码" prop="password">
          <el-input v-model="resetForm.password" type="password" show-password placeholder="至少 8 位，含字母和数字" />
        </el-form-item>
      </el-form>
      <div class="dialog-tip">重置后该账号所有设备都会退出登录。</div>
      <template #footer>
        <div class="dialog-footer">
          <el-button @click="resetVisible = false">取消</el-button>
          <el-button type="primary" :loading="submitting" @click="submitReset">确认重置</el-button>
        </div>
      </template>
    </el-dialog>

    <!-- 调整角色 -->
    <el-dialog v-model="roleVisible" title="调整系统角色" width="420px" :close-on-click-modal="false">
      <div class="dialog-tip">
        账号：<strong>{{ roleForm.username }}</strong>
      </div>
      <el-radio-group v-model="roleForm.role" class="role-group">
        <el-radio value="USER">普通用户</el-radio>
        <el-radio value="ADMIN">系统管理员</el-radio>
      </el-radio-group>
      <div class="dialog-tip">调整后该账号需要重新登录才会刷新权限。</div>
      <template #footer>
        <div class="dialog-footer">
          <el-button @click="roleVisible = false">取消</el-button>
          <el-button type="primary" :loading="submitting" @click="submitRole">保存</el-button>
        </div>
      </template>
    </el-dialog>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { ElMessage, ElMessageBox, type FormInstance, type FormRules } from 'element-plus'
import { Plus } from '@element-plus/icons-vue'
import { userAdminApi } from '@/api/userAdmin'
import { knowledgeBaseApi } from '@/api/knowledgeBase'
import { useUserStore } from '@/stores/user'
import { formatTime } from '@/utils/format'
import type { AccountStatus, AdminUserItem, SystemRole } from '@/types/userAdmin'
import type { KnowledgeBaseOption } from '@/types/knowledge-base'

const userStore = useUserStore()
const currentUserId = computed(() => userStore.user?.userId)

const filters = ref<{ keyword: string; role: SystemRole | ''; status: AccountStatus | '' }>({
  keyword: '',
  role: '',
  status: ''
})

const rows = ref<AdminUserItem[]>([])
const total = ref(0)
const page = ref(1)
const size = ref(20)
const loading = ref(false)
const submitting = ref(false)

const fetchList = async () => {
  loading.value = true
  try {
    const data = await userAdminApi.list({
      keyword: filters.value.keyword || undefined,
      role: filters.value.role,
      status: filters.value.status,
      page: page.value,
      size: size.value
    })
    rows.value = data.items
    total.value = data.total
  } catch {
    rows.value = []
  } finally {
    loading.value = false
  }
}

const handleSearch = () => {
  page.value = 1
  fetchList()
}

const handleReset = () => {
  filters.value = { keyword: '', role: '', status: '' }
  handleSearch()
}

// ---------- 新建账号 ----------
const createVisible = ref(false)
const createFormRef = ref<FormInstance>()
const createForm = ref<{ username: string; password: string; email: string; role: SystemRole; defaultKbId?: number }>({
  username: '',
  password: '',
  email: '',
  role: 'USER'
})

/** 新建账号时可选的默认知识库 */
const kbOptions = ref<KnowledgeBaseOption[]>([])

const loadKbOptions = async () => {
  try {
    kbOptions.value = await knowledgeBaseApi.getSelectable()
  } catch {
    kbOptions.value = []
  }
}

const passwordRule = {
  validator: (_rule: unknown, value: string, callback: (error?: Error) => void) => {
    if (!value || value.length < 8) {
      callback(new Error('密码至少 8 位'))
      return
    }
    if (!/[A-Za-z]/.test(value) || !/\d/.test(value)) {
      callback(new Error('密码需同时包含字母和数字'))
      return
    }
    callback()
  },
  trigger: 'blur'
}

const createRules: FormRules = {
  username: [
    { required: true, message: '请输入用户名', trigger: 'blur' },
    { min: 3, max: 50, message: '用户名长度需在 3-50 之间', trigger: 'blur' }
  ],
  password: [{ required: true, message: '请输入初始密码', trigger: 'blur' }, passwordRule],
  email: [{ type: 'email', message: '邮箱格式不正确', trigger: 'blur' }]
}

const openCreate = () => {
  createForm.value = { username: '', password: '', email: '', role: 'USER', defaultKbId: undefined }
  createVisible.value = true
  if (kbOptions.value.length === 0) {
    loadKbOptions()
  }
}

const submitCreate = async () => {
  const valid = await createFormRef.value?.validate().catch(() => false)
  if (!valid) return
  submitting.value = true
  try {
    await userAdminApi.create({
      username: createForm.value.username.trim(),
      password: createForm.value.password,
      email: createForm.value.email || undefined,
      role: createForm.value.role,
      defaultKbId: createForm.value.defaultKbId ?? undefined
    })
    ElMessage.success('账号创建成功')
    createVisible.value = false
    fetchList()
  } catch {
    // 错误提示由请求拦截器统一处理
  } finally {
    submitting.value = false
  }
}

// ---------- 重置密码 ----------
const resetVisible = ref(false)
const resetFormRef = ref<FormInstance>()
const resetForm = ref<{ id: number; username: string; password: string }>({ id: 0, username: '', password: '' })

const resetRules: FormRules = {
  password: [{ required: true, message: '请输入新密码', trigger: 'blur' }, passwordRule]
}

const openReset = (row: AdminUserItem) => {
  resetForm.value = { id: row.id, username: row.username, password: '' }
  resetVisible.value = true
}

const submitReset = async () => {
  const valid = await resetFormRef.value?.validate().catch(() => false)
  if (!valid) return
  submitting.value = true
  try {
    await userAdminApi.resetPassword(resetForm.value.id, resetForm.value.password)
    ElMessage.success('密码已重置，该账号需重新登录')
    resetVisible.value = false
  } catch {
    // ignore
  } finally {
    submitting.value = false
  }
}

// ---------- 调整角色 ----------
const roleVisible = ref(false)
const roleForm = ref<{ id: number; username: string; role: SystemRole }>({ id: 0, username: '', role: 'USER' })

const openRole = (row: AdminUserItem) => {
  roleForm.value = { id: row.id, username: row.username, role: row.role === 'ADMIN' ? 'USER' : 'ADMIN' }
  roleVisible.value = true
}

const submitRole = async () => {
  submitting.value = true
  try {
    await userAdminApi.updateRole(roleForm.value.id, roleForm.value.role)
    ElMessage.success('系统角色已更新')
    roleVisible.value = false
    fetchList()
  } catch {
    // ignore
  } finally {
    submitting.value = false
  }
}

// ---------- 停用 / 启用 ----------
const toggleStatus = async (row: AdminUserItem) => {
  const target: AccountStatus = row.status === 'active' ? 'disabled' : 'active'
  const actionText = target === 'disabled' ? '停用' : '启用'
  try {
    await ElMessageBox.confirm(
      target === 'disabled'
        ? `停用后「${row.username}」将立即退出登录且无法再登录，确认停用？`
        : `确认启用「${row.username}」？`,
      `${actionText}账号`,
      { type: 'warning', confirmButtonText: `确认${actionText}`, cancelButtonText: '取消' }
    )
  } catch {
    return
  }
  try {
    await userAdminApi.updateStatus(row.id, target)
    ElMessage.success(`已${actionText}`)
    fetchList()
  } catch {
    // ignore
  }
}

onMounted(fetchList)
</script>

<style scoped lang="scss">
.user-admin-page {
  padding: 24px;
}

.page-header {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  margin-bottom: 20px;

  h2 {
    margin: 0 0 6px;
    font-size: 20px;
    font-weight: 600;
    color: #0f172a;
  }

  p {
    margin: 0;
    font-size: 13px;
    color: #64748b;
  }
}

.toolbar {
  display: flex;
  align-items: center;
  gap: 12px;
  margin-bottom: 16px;
  padding: 16px;
  background: #fff;
  border: 1px solid #e2e8f0;
  border-radius: 10px;
}

.search-input {
  width: 240px;
}

.filter-select {
  width: 140px;
}

.table-card {
  padding: 8px 16px 16px;
  background: #fff;
  border: 1px solid #e2e8f0;
  border-radius: 10px;
}

.username {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-weight: 500;
  color: #1e293b;
}

.self-hint {
  font-size: 12px;
  color: #94a3b8;
}

.pagination-wrapper {
  display: flex;
  justify-content: flex-end;
  margin-top: 16px;
}

.dialog-footer {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
}

.dialog-tip {
  margin-top: 8px;
  font-size: 12px;
  color: #94a3b8;
}

.form-hint {
  margin-top: 4px;
  font-size: 12px;
  line-height: 1.5;
  color: #94a3b8;
}

.role-group {
  margin: 12px 0;
}
</style>
