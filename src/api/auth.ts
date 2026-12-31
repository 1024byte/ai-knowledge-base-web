import apiClient from './index'

export interface LoginRequest {
  username: string
  password: string
  deviceId: string
}

export interface LoginResponse {
  accessToken: string
  refreshToken: string
  deviceId: string
  userId: number
  username: string
  role: string
}

export interface RefreshRequest {
  refreshToken: string
}

export interface RefreshResponse {
  accessToken: string
  refreshToken: string
}

export interface UserInfoResponse {
  userId: number
  username: string
  email: string
  role: string
}

export interface ChangePasswordRequest {
  oldPassword: string
  newPassword: string
}

export const authApi = {
  login: (data: LoginRequest): Promise<LoginResponse> => {
    return apiClient.post('/auth/login', data)
  },

  refresh: (data: RefreshRequest): Promise<RefreshResponse> => {
    return apiClient.post('/auth/refresh', data)
  },

  getUserInfo: (): Promise<UserInfoResponse> => {
    return apiClient.get('/auth/me')
  },

  logout: (): Promise<void> => {
    return apiClient.post('/auth/logout')
  },

  changePassword: (data: ChangePasswordRequest): Promise<void> => {
    return apiClient.put('/auth/password', data)
  }
}