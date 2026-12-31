import apiClient from './index'
import type {
  AccountStatus,
  AdminUserItem,
  AdminUserPage,
  CreateAccountRequest,
  SystemRole
} from '@/types/userAdmin'

export interface AdminUserQuery {
  keyword?: string
  role?: SystemRole | ''
  status?: AccountStatus | ''
  page: number
  size: number
}

export const userAdminApi = {
  list: (params: AdminUserQuery): Promise<AdminUserPage> => {
    return apiClient.get('/admin/users', { params })
  },

  create: (data: CreateAccountRequest): Promise<AdminUserItem> => {
    return apiClient.post('/admin/users', data)
  },

  updateStatus: (id: number, status: AccountStatus): Promise<void> => {
    return apiClient.put(`/admin/users/${id}/status`, { status })
  },

  updateRole: (id: number, role: SystemRole): Promise<void> => {
    return apiClient.put(`/admin/users/${id}/role`, { role })
  },

  resetPassword: (id: number, password: string): Promise<void> => {
    return apiClient.put(`/admin/users/${id}/password`, { password })
  }
}
