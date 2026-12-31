import apiClient from './index'
import type {
  MemberItem,
  UserSearchItem,
  AddMemberRequest,
  UpdateMemberRoleRequest
} from '@/types/member'

export const memberApi = {
  searchUsers: (keyword: string, kbId: number): Promise<UserSearchItem[]> => {
    return apiClient.get('/users/search', { params: { keyword, kbId } })
  },

  getMembers: (kbId: number): Promise<MemberItem[]> => {
    return apiClient.get(`/knowledge-bases/${kbId}/members`)
  },

  addMember: (kbId: number, data: AddMemberRequest): Promise<null> => {
    return apiClient.post(`/knowledge-bases/${kbId}/members`, data)
  },

  updateMemberRole: (kbId: number, userId: number, data: UpdateMemberRoleRequest): Promise<null> => {
    return apiClient.put(`/knowledge-bases/${kbId}/members/${userId}`, data)
  },

  removeMember: (kbId: number, userId: number): Promise<null> => {
    return apiClient.delete(`/knowledge-bases/${kbId}/members/${userId}`)
  }
}