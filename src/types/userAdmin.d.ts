export type SystemRole = 'USER' | 'ADMIN'
export type AccountStatus = 'active' | 'disabled'

export interface AdminUserItem {
  id: number
  username: string
  email?: string | null
  role: SystemRole
  status: AccountStatus
  kbCount: number
  createTime: string
}

export interface AdminUserPage {
  items: AdminUserItem[]
  total: number
  page: number
  size: number
}

export interface CreateAccountRequest {
  username: string
  password: string
  email?: string
  role?: SystemRole
  /** 默认知识库：选了就以只读身份加入，登录后立刻有内容可看 */
  defaultKbId?: number
}
