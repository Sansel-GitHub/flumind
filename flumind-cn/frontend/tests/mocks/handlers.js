import { http, HttpResponse } from 'msw';

const API_BASE = '/api';

export const handlers = [
  http.post(`${API_BASE}/auth/login`, async ({ request }) => {
    const body = await request.json();
    return HttpResponse.json({
      success: true,
      data: {
        accessToken: 'mock-access-token-' + Date.now(),
        refreshToken: 'mock-refresh-token',
        user: {
          id: 1,
          email: body.email || 'test@example.com',
          name: 'Test User'
        }
      }
    });
  }),

  http.post(`${API_BASE}/auth/register`, async ({ request }) => {
    const body = await request.json();
    return HttpResponse.json({
      success: true,
      data: {
        accessToken: 'mock-access-token',
        user: {
          id: 2,
          email: body.email || 'new@example.com',
          name: body.name || 'New User'
        }
      }
    });
  }),

  http.post(`${API_BASE}/auth/logout`, () => {
    return HttpResponse.json({ success: true });
  }),

  http.get(`${API_BASE}/auth/me`, () => {
    return HttpResponse.json({
      success: true,
      data: {
        id: 1,
        email: 'test@example.com',
        name: 'Test User'
      }
    });
  }),

  http.get(`${API_BASE}/boards`, () => {
    return HttpResponse.json({
      success: true,
      data: {
        boards: [
          {
            id: 'board-1',
            title: '测试白板 1',
            createdAt: '2026-01-01T00:00:00Z',
            updatedAt: '2026-03-29T00:00:00Z',
            data: {
              cards: [],
              connections: []
            }
          },
          {
            id: 'board-2',
            title: '测试白板 2',
            createdAt: '2026-02-01T00:00:00Z',
            updatedAt: '2026-03-29T00:00:00Z',
            data: {
              cards: [],
              connections: []
            }
          }
        ],
        total: 2
      }
    });
  }),

  http.get(`${API_BASE}/boards/:id`, ({ params }) => {
    return HttpResponse.json({
      success: true,
      data: {
        id: params.id,
        title: '测试白板',
        data: {
          cards: [
            {
              id: 'card-1',
              type: 'text',
              x: 100,
              y: 100,
              width: 200,
              height: 100,
              content: '测试卡片内容'
            }
          ],
          connections: []
        }
      }
    });
  }),

  http.post(`${API_BASE}/boards`, async ({ request }) => {
    const body = await request.json();
    return HttpResponse.json({
      success: true,
      data: {
        id: 'board-new-' + Date.now(),
        title: body.title || '新白板',
        data: { cards: [], connections: [] }
      }
    });
  }),

  http.put(`${API_BASE}/boards/:id`, async ({ params, request }) => {
    const body = await request.json();
    return HttpResponse.json({
      success: true,
      data: {
        id: params.id,
        ...body
      }
    });
  }),

  http.delete(`${API_BASE}/boards/:id`, () => {
    return HttpResponse.json({ success: true });
  }),

  http.post(`${API_BASE}/ai/execute`, async ({ request }) => {
    const body = await request.json();
    
    await new Promise(resolve => setTimeout(resolve, 500));
    
    const prompt = body.prompt || '';
    
    if (prompt.includes('图') || prompt.includes('image')) {
      return HttpResponse.json({
        success: true,
        data: {
          type: 'image',
          result: 'https://via.placeholder.com/512x512?text=AI+Generated+Image',
          prompt: prompt
        }
      });
    }
    
    return HttpResponse.json({
      success: true,
      data: {
        type: 'text',
        result: `AI 生成结果: ${prompt}`,
        prompt: prompt
      }
    });
  }),

  http.post(`${API_BASE}/workflow/execute`, async ({ request }) => {
    const body = await request.json();
    
    await new Promise(resolve => setTimeout(resolve, 1000));
    
    return HttpResponse.json({
      success: true,
      data: {
        workflowId: body.workflowId,
        result: {
          cards: [
            {
              type: 'ai-prompt',
              content: `工作流执行结果: ${body.input || ''}`,
              source: 'workflow'
            }
          ]
        }
      }
    });
  }),

  http.get(`${API_BASE}/assets/workflows`, () => {
    return HttpResponse.json({
      success: true,
      data: {
        workflows: [
          {
            id: 'workflow-1',
            name: '产品描述生成',
            description: '根据产品名称生成详细描述',
            category: '电商'
          },
          {
            id: 'workflow-2',
            name: '主图生成',
            description: '生成电商主图',
            category: '电商'
          }
        ]
      }
    });
  }),

  http.get(`${API_BASE}/assets/prompts`, () => {
    return HttpResponse.json({
      success: true,
      data: {
        prompts: [
          {
            id: 'prompt-1',
            title: '产品描述模板',
            content: '请为以下产品生成详细描述...',
            category: '电商'
          }
        ]
      }
    });
  }),

  http.post(`${API_BASE}/upload/image`, async () => {
    return HttpResponse.json({
      success: true,
      data: {
        url: 'https://via.placeholder.com/800x600?text=Uploaded+Image',
        key: 'uploads/mock-image-' + Date.now()
      }
    });
  }),

  http.post(`${API_BASE}/share`, async ({ request }) => {
    const body = await request.json();
    return HttpResponse.json({
      success: true,
      data: {
        shareId: 'share-' + Date.now(),
        shareUrl: `https://example.com/share/${Date.now()}`,
        ...body
      }
    });
  })
];
