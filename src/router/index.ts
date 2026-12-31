import { createRouter, createWebHistory, RouteRecordRaw } from 'vue-router'
import { ElMessage } from 'element-plus'
import { getToken, getUserInfo } from '@/utils/auth'

const routes: RouteRecordRaw[] = [
  {
    path: '/login',
    name: 'Login',
    component: () => import('@/views/Login.vue'),
    meta: {
      title: '登录',
      requiresAuth: false
    }
  },
  {
    path: '/',
    component: () => import('@/layouts/SidebarLayout.vue'),
    meta: {
      requiresAuth: true
    },
    redirect: '/home',
    children: [
      {
        path: 'home',
        name: 'Home',
        component: () => import('@/views/HomePage.vue'),
        meta: {
          title: '系统看板'
        }
      },
      {
        path: 'ai-model',
        name: 'AIModelConfig',
        component: () => import('@/views/AIModelConfig.vue'),
        meta: {
          title: 'AI模型配置',
          systemAdminOnly: true
        }
      },
      {
        path: 'prompt-template',
        name: 'PromptTemplate',
        component: () => import('@/views/PromptTemplate.vue'),
        meta: {
          title: 'Prompt模板管理',
          systemAdminOnly: true
        }
      },
      {
        path: 'knowledge-management',
        name: 'KnowledgeManagement',
        component: () => import('@/views/KnowledgeManagement.vue'),
        meta: {
          title: '知识管理'
        }
      },
      {
        path: 'knowledge-base',
        name: 'KnowledgeBaseManagement',
        component: () => import('@/views/KnowledgeBaseManagement.vue'),
        meta: {
          title: '知识库管理'
        }
      },
      {
        path: 'knowledge-snippet',
        name: 'KnowledgeSnippet',
        component: () => import('@/views/KnowledgeSnippet.vue'),
        meta: {
          title: '知识片段管理'
        }
      },
      {
        path: 'recall-test',
        name: 'RecallTest',
        component: () => import('@/views/RecallTest.vue'),
        meta: {
          title: '召回测试'
        }
      },
      {
        path: 'evaluation',
        name: 'Evaluation',
        component: () => import('@/views/EvaluationCenter.vue'),
        meta: {
          title: '评测中心'
        }
      },
      {
        path: 'evaluation/runs/:id',
        name: 'EvaluationRunDetail',
        component: () => import('@/views/EvaluationRunDetail.vue'),
        meta: {
          title: '评测报告'
        }
      },
      {
        path: 'param-management',
        name: 'ParamManagement',
        component: () => import('@/views/ParameterManagement.vue'),
        meta: {
          title: '参数管理',
          systemAdminOnly: true
        }
      },
      {
        path: 'member-management',
        name: 'MemberManagement',
        component: () => import('@/views/MemberManagement.vue'),
        meta: {
          title: '成员管理'
        }
      },
      {
        path: 'user-admin',
        name: 'UserAdmin',
        component: () => import('@/views/UserAdmin.vue'),
        meta: {
          title: '账号管理',
          systemAdminOnly: true
        }
      },
      {
        path: 'chat',
        name: 'Chat',
        component: () => import('@/layouts/MainLayout.vue'),
        meta: {
          title: '智能问答'
        }
      },
      {
        path: 'session-review',
        name: 'SessionReview',
        component: () => import('@/views/SessionReview.vue'),
        meta: {
          title: '会话记录评价'
        }
      },
      {
        path: 'document/:id',
        name: 'DocumentContent',
        component: () => import('@/views/DocumentContent.vue'),
        meta: {
          title: '文档内容'
        }
      }
    ]
  },
  {
    path: '/:pathMatch(.*)*',
    name: 'NotFound',
    component: () => import('@/views/NotFound.vue'),
    meta: {
      title: '页面未找到',
      requiresAuth: false
    }
  }
]

const router = createRouter({
  history: createWebHistory(),
  routes
})

router.beforeEach((to, _from, next) => {
  const title = to.meta.title as string
  document.title = title ? `${title} - RAG 知识库` : 'RAG 知识库'

  const requiresAuth = to.meta.requiresAuth !== false
  const token = getToken()

  if (requiresAuth && !token) {
    next({ name: 'Login', query: { redirect: to.fullPath } })
    return
  }

  if (to.name === 'Login' && token) {
    next({ name: 'KnowledgeManagement' })
    return
  }

  if (to.meta.systemAdminOnly) {
    const role = (getUserInfo()?.role || '').toUpperCase()
    if (role !== 'ADMIN') {
      ElMessage.warning('当前账号无权访问该页面')
      next({ name: 'Home' })
      return
    }
  }

  next()
})

export default router