import type { Row } from './db.ts'

export function seedEmpty(add: (t: string, v: Row) => Row) {
  add('settings', { userName: 'Atrium User', weatherCity: 'Guangzhou', authEmail: 'user@atrium.local' })
  add('profile', {
    name: 'Atrium User',
    gender: '',
    ethnicity: '',
    idCard: '',
    phone: '',
    email: 'user@atrium.local',
    studentId: '',
    politicalStatus: '',
    registeredAddress: '',
    address: '',
    postalCode: '',
    university: '',
    major: '',
    graduationYear: new Date().getFullYear() + 1,
    gpa: null,
    skills: [],
    education: [],
    projects: [],
    familyContacts: [],
    bio: '',
  })
  ;['个人主档案', '全部材料', '证书荣誉', '学科竞赛', '科研与软著', '语言成绩', '证件卡包'].forEach((name, i) =>
    add('credential_groups', { name, parentId: i >= 3 && i <= 5 ? 3 : null }),
  )
}

export function seed(add: (t: string, v: Row) => Row, day: (n?: number, d?: Date) => string) {
  const today = day(),
    now = new Date(),
    month = today.slice(0, 7),
    prev = day(0, new Date(now.getFullYear(), now.getMonth() - 1, 1)).slice(0, 7)
  const idCard = '440100200405161234'

  add('settings', { userName: '林澈', weatherCity: '广州', authEmail: 'demo@atrium.local' })
  add('profile', {
    name: '林澈',
    gender: '男',
    ethnicity: '汉族',
    idCard,
    phone: '13800001234',
    email: 'demo@atrium.local',
    studentId: '2023010618',
    politicalStatus: '共青团员',
    registeredAddress: '广东省广州市示范区学术路 100 号',
    address: '广东省广州市示范大学信息学院',
    postalCode: '',
    university: '示例理工大学',
    major: '空间信息与计算机科学',
    graduationYear: 2027,
    gpa: 3.92,
    skills: [
      'Python',
      'C++',
      'PyTorch',
      'Open3D',
      'PCL',
      'OpenCV',
      '3DGS / NeRF',
      'TypeScript',
      'React',
      'QGIS',
      'CesiumJS',
      'MCP / AI Agents',
      'LaTeX',
    ],
    education: [
      { school: '星海大学 · 智能系统实验室', degree: '计算机技术 · 硕士研究生（示例）', start: 2027, end: 2030 },
      { school: '示例理工大学 · 信息工程学院', degree: '空间信息科学 · 理学学士', start: 2023, end: 2027 },
    ],
    projects: [
      {
        title: 'Multi-Modal 3DGS 场景重建基准实验',
        result: '构建多视角几何正则化评估管线，显著降低稀疏视角下的重建误差',
      },
      {
        title: 'GeoAgent · 基于 MCP 协议的自动化工具编排框架',
        result: '集成多个工具插件与工作流编排器，提升批处理自动化效率',
      },
      {
        title: 'AtlasWeb · 3D 地理场景交互式可视化平台',
        result: '基于 WebGL 与现代前端架构，支持大规模点云与倾斜摄影在线浏览',
      },
    ],
    familyContacts: [{ name: '林先生', relation: '父亲', phone: '13900001234' }],
    bio: 'Demo Workspace Profile — 专注三维视觉重建（3DGS/NeRF）、点云感知与本地优先 AI 工作流设计。',
  })

  ;['个人主档案', '全部材料', '证书荣誉', '学科竞赛', '科研与软著', '语言成绩', '证件卡包'].forEach((name, i) =>
    add('credential_groups', { name, parentId: i >= 3 && i <= 5 ? 3 : null }),
  )

  ;[
    '全国大学生空间信息开发竞赛一等奖',
    '省级大学生计算机设计大赛二等奖',
    '《三维场景可视化系统》软件著作权',
    '英语六级',
    '学生证',
    '居民身份证',
  ].forEach((name, i) =>
    add('credentials', {
      name,
      groupId: [4, 4, 5, 6, 7, 7][i],
      number: i === 5 ? idCard : i === 4 ? '2023010618' : 'DEMO-CERT-2026-' + i,
      issuer: ['竞赛组委会', '省级教育厅', '国家版权中心', '考试院', '示例理工大学', '示范区公安机关'][i],
      issueDate: ['2025-11-20', '2026-06-18', '2025-12-10', '2025-06-15', '2023-09-01', '2022-08-01'][i],
      expiryDate: i === 5 ? '2035-09-01' : null,
      level: ['国家级', '省级', '国家级', '六级', '', ''][i],
      type: i >= 4 ? 'id_card' : 'certificate',
      ocrText: name + ' 林澈',
      notes: '示例档案材料',
    }),
  )

  let i = 0
  for (const [city, province, lng, lat, names] of [
    ['广州', '广东', 113.26, 23.13, '陈屿 沈禾 陆川 林溪 李遥 王桐 余风 徐南 孙清 罗敏 郭一 沈航'],
    ['重庆', '重庆', 106.55, 29.56, '许舟 周宁 吴越 李松 郑星 方圆 张晓 季雨'],
    ['上海', '上海', 121.47, 31.23, '赵岚 秦山 高晨 陈可 王蓉'],
    ['北京', '北京', 116.41, 39.9, '梁安 黄欣 林达 杨青'],
    ['武汉', '湖北', 114.31, 30.59, '肖月 孙昊 李云'],
  ] as const) {
    for (const name of names.split(' ')) {
      const j = [0, 1, 12, 13].indexOf(i)
      add('friends', {
        name,
        city,
        province,
        lng,
        lat,
        organization:
          ['云图研究院', '示例理工大学', '星海智能实验室', '空间工程中心'][j] ??
          city + ['空间研究院', '大学', '视觉实验室'][i % 3],
        role: ['研发同事', '同窗好友', '实验室伙伴', '资深工程师'][j] ?? ['算法工程师', '研究生', '三维研发'][i % 3],
        tags: [['同学', '校友', '实习'][i % 3]],
        intimacy: 95 - i,
        birthday: '2003-' + day(3 + i * 10).slice(5),
        lastContact: day(-([2, 6, 90, 10][j] ?? i)),
        pinned: i === 12,
        notes: ['技术交流', '讨论 3DGS 实验', '课题合作', '行业前辈'][j] ?? '',
      })
      i++
    }
  }
  for (const friendId of [1, 2, 14])
    add('friend_interactions', {
      friendId,
      date: day(friendId === 1 ? -2 : friendId === 2 ? -6 : -10),
      content: friendId === 2 ? '讨论论文复现实验' : '交流科研与工程经验',
      kind: '微信',
    })

  // Paper collections
  add('paper_collections', { name: '3DGS 与三维重建', parentId: null, color: '#2563EB' })
  add('paper_collections', { name: 'LiDAR 点云配准', parentId: null, color: '#0284C7' })
  add('paper_collections', { name: 'AI Agents 与工具编排', parentId: null, color: '#4F46E5' })
  add('paper_collections', { name: '具身智能与感知', parentId: null, color: '#7C3AED' })

  const highlight = '几何正则化约束下重建误差降低至 RMSE = 2.71 cm，PSNR / SSIM / LPIPS 指标均优于基础基线。'
  ;['LiDAR-Guided 3DGS', 'Vanilla 3DGS', 'Nerfacto', 'Weighted ICP', 'NDT', 'GICP', 'FGR'].forEach((method, k) => {
    const rmse = [2.71, 4.82, 5.15, 3.2, 4.4, 3.8, 4.1][k],
      limitation = ['强动态扰动', '几何伪影', '训练耗时久', '单一场景', '分辨率受限', '计算耗时', '噪声敏感'][k]
    const thesisNote = k === 0 ? '关联项目 [[Multi-Modal 3DGS 场景重建]] 与实验复盘笔记' : '作为三维重建与配准基线对比'
    const pages = [
      '多模态三维场景重建面临遮挡与几何漂移等关键挑战',
      '相关工作：3DGS、NeRF 与 LiDAR 点云配准方法综述',
      k ? method + ' 标准实现与参数配置' : '粗到精点云对齐 + 语义感知自适应几何优化',
      '体素下采样 → 统计滤波锚点 → 几何正则化 ' + method,
      '实验数据集：多视角户外三维重建基准数据',
      k ? `对比实验 RMSE = ${rmse} cm` : highlight,
      '消融实验与伪影抑制模块分析',
      '多视角渲染质量 PSNR / SSIM / LPIPS 对比',
      limitation,
      '讨论与实时端侧部署展望',
      '结论',
      '参考文献',
    ]
    add('papers', {
      title: k ? `${method} 三维重建与配准基线研究` : 'Geometry-Guided 3D Gaussian Splatting for Multi-Modal Scene Reconstruction',
      authors: k ? ['Kerbl et al.', 'Tancik et al.', 'Wu et al.', 'Fang et al.', 'Yu et al.', 'Lu et al.'][k - 1] : 'Alex Lin, S. Chen*',
      year: k === 0 ? 2026 : 2025 - Math.floor(k / 3),
      venue: k === 0 ? 'Demo Vision Journal' : 'ISPRS / SIGGRAPH / 空间视觉会议',
      doi: k === 0 ? '10.1000/demo.3dgs.2026' : '',
      status: k ? 'completed' : 'reading',
      currentPage: k ? 12 : 6,
      totalPages: 12,
      pages,
      summary: {
        triage: pages[0],
        method: pages[2],
        experiments: pages[5],
        reproduction: '依赖 PyTorch + CUDA 环境，建议使用官方点云预处理脚本复现基准。',
        innovation: limitation,
        thesisLink: thesisNote,
      },
      method,
      dataset: 'Multi-Modal 3D Benchmark',
      rmse,
      limitation,
      thesisNote,
      collectionId: k < 3 ? 1 : 2,
      tags: k === 0 ? ['核心基线', '3DGS'] : ['对比方法', '已精读'],
      starred: k < 2 ? 1 : 0,
      itemType: 'journalArticle',
      lastReadAt: k ? prev + '-12' : today,
      completedAt: k ? prev + '-12' : null,
    })
  })
  add('paper_annotations', { paperId: 1, page: 6, highlight, comment: '重点核对几何正则化权重消融实验' })

  // Accounts
  ;[
    { name: '招商银行储蓄卡', category: '资金账户', balance: 14200, note: '工资与储蓄卡', isLiability: 0, sortOrder: 1 },
    { name: '微信钱包', category: '资金账户', balance: 2680.5, note: '日常消费零钱', isLiability: 0, sortOrder: 2 },
    { name: '支付宝', category: '资金账户', balance: 1845, note: '日常与生活缴费', isLiability: 0, sortOrder: 3 },
    { name: '校园一卡通', category: '资金账户', balance: 246.8, note: '食堂与打印', isLiability: 0, sortOrder: 4 },
    { name: '货币基金', category: '投资理财', balance: 8500, note: '应急备用金', isLiability: 0, sortOrder: 5 },
    { name: '信用账户', category: '信用负债', balance: 620, note: '每月自动还款', isLiability: 1, sortOrder: 6 },
    { name: '待报销与 AA 应收', category: '应收借出', balance: 454, note: '差旅与聚餐垫付', isLiability: 0, sortOrder: 7 },
  ].forEach((a) => add('accounts', a))

  // Projects (4 demo projects)
  const nowIso = today + ' 10:00:00'
  add('projects', {
    title: 'Multi-Modal 3DGS 场景重建',
    category: '学术科研',
    status: 'active',
    progress: 68,
    markdown: [
      '# Multi-Modal 3DGS 场景重建',
      '## 多模态点云配准',
      '- 手持 LiDAR 与无人机影像粗到精对齐',
      '- 体素下采样与统计滤波几何锚点',
      '## 几何正则化优化',
      '- 局部法向一致性约束抑制伪影',
      '- 跨场景定量精度评估',
      '## 开源复现与消融实验',
      '- 清理训练脚本与配置文件',
      '- 整理核心消融对比表格',
    ].join('\n'),
    nodeNotes: {
      '局部法向一致性约束抑制伪影': '重点关注平滑权重对边缘清晰度的影响，配合每日小记跟踪超参数敏感度。',
    },
    nodePositions: {},
    updatedAt: nowIso,
  })
  add('projects', {
    title: 'GeoAgent · MCP 多智能体插件',
    category: '工程项目',
    status: 'active',
    progress: 75,
    markdown: [
      '# GeoAgent 多智能体工作流',
      '## 核心架构',
      '- 专用 Agent 分工与工具路由',
      '- 标准 MCP 服务器接口封装',
      '## 评测与优化',
      '- 空间拓扑质检前置策略',
      '- 端到端延迟与准确率基准',
    ].join('\n'),
    nodeNotes: {},
    nodePositions: {},
    updatedAt: nowIso,
  })
  add('projects', {
    title: 'AtlasWeb · 三维交互可视化平台',
    category: '工程项目',
    status: 'active',
    progress: 82,
    markdown: [
      '# AtlasWeb 三维可视化',
      '## 渲染管线',
      '- 3D Tiles 流式加载与 LOD 调度',
      '- 轻量标注与漫游视角保存',
    ].join('\n'),
    nodeNotes: {},
    nodePositions: {},
    updatedAt: nowIso,
  })
  add('projects', {
    title: 'C++ / Open3D 点云工程训练',
    category: '技能成长',
    status: 'learning',
    progress: 45,
    markdown: [
      '# 点云工程核心能力',
      '## 现代 C++ 与 CMake',
      '- 内存管理与并行加速',
      '## 几何算法手写',
      '- KD-Tree 与 ICP 配准实现',
    ].join('\n'),
    nodeNotes: {},
    nodePositions: {},
    updatedAt: nowIso,
  })

  // Transactions & budgets
  const bill = (date: string, category: string, amount: number, extra: Row = {}) =>
    add('transactions', {
      date,
      category,
      amount,
      type: ['实习', '生活费'].includes(category) ? 'income' : 'expense',
      ...extra,
    })
  bill(prev + '-01', '实习', 3600, { account: '招商银行储蓄卡', accountId: 1 })
  bill(prev + '-05', '房租', 1200, { account: '招商银行储蓄卡', accountId: 1 })
  bill(prev + '-12', '餐饮', 1220, { account: '微信钱包', accountId: 2 })
  for (const m of new Set([month, ...(prev === '2027-05' ? [] : ['2027-05'])])) {
    const d = (n: number) => m + '-' + String(m === month ? Math.min(n, now.getDate()) : n).padStart(2, '0')
    bill(d(1), '实习', 3600, { account: '招商银行储蓄卡', accountId: 1 })
    bill(d(2), '生活费', 2000, { account: '支付宝', accountId: 3 })
    bill(d(3), '房租', 1200, { account: '招商银行储蓄卡', accountId: 1 })
    bill(d(12), '餐饮', 86, { friendId: 1, notes: '聚餐 AA', splitType: 'aa', settlementStatus: 'pending', account: '微信钱包', accountId: 2 })
    bill(d(14), '交通', 320, { notes: '差旅交通', splitType: 'reimburse', settlementStatus: 'reviewing', account: '支付宝', accountId: 3 })
    bill(d(16), '办公', 48, { notes: '打印费', splitType: 'reimburse', settlementStatus: 'to_submit', account: '校园一卡通', accountId: 4 })
    bill(d(17), '餐饮', 714, { account: '微信钱包', accountId: 2 })
    bill(d(8), '交通', 32, { account: '支付宝', accountId: 3 })
    ;['总预算', '餐饮', '交通'].forEach((category, k) => add('budgets', { month: m, category, amount: [4000, 1000, 800][k] }))
  }

  // Career demo
  const criteria = ['总包', '生活成本', '成长', '工作平衡', '同城好友']
  criteria.forEach((name, k) => add('offer_criteria', { name, weight: [30, 20, 25, 15, 10][k] }))
  ;['示例科技 A', '星云智驾 Lab', '远景地图', '云图软件', '前沿机器人', '深空感知', '轻舟视觉', '极光智能', '北极星数据', '蓝海研究院'].forEach(
    (company, k) =>
      add('job_applications', {
        company,
        position: ['3D 视觉与重建算法实习', '具身智能感知研发', '点云算法工程师', 'AI Agent 应用研发', '空间智能与 SLAM 算法'][k] ?? '三维感知算法',
        stage: ['prepare', 'applied', 'interview', 'offer', 'offer'][k] ?? 'applied',
        date: k === 2 ? today + ' 09:30' : prev + '-20',
        appliedAt: k ? prev + '-08' : null,
        interviewAt: k >= 3 && k <= 5 ? prev + '-15' : k === 2 ? today : null,
        friendId: k === 3 ? 1 : k === 4 ? 14 : null,
        resumeVersion: 'v1',
        archived: k > 4,
        salary: ['300-400/天', '350/天', '25k-38k', '20k-30k', '30k-45k'][k] ?? '面议',
        scores: k === 3 || k === 4 ? Object.fromEntries(criteria.map((n, j) => [n, (k === 3 ? [8, 8, 8, 8, 9] : [9, 7, 9, 7, 7])[j]])) : {},
      }),
  )

  // Todos (6 demo tasks)
  ;[
    ['整理 3DGS 实验开源代码与文档', '09:00', '11:30', '科研', 0],
    ['GeoAgent MCP 工具链联调', '14:00', '16:30', '项目', 0],
    ['三维可视化模块性能测试', '16:45', '18:00', '项目', 0],
    ['每日 C++ / 点云算法练习', '08:00', '08:50', '学习', 1],
  ].forEach(([title, s, e, cat, done]) =>
    add('todos', { title, date: today, deadline: e, startAt: `${today} ${s}`, endAt: `${today} ${e}`, category: cat, completed: done }),
  )
  add('todos', {
    title: '准备多模态感知文献组会汇报',
    date: day(1),
    deadline: '17:00',
    startAt: `${day(1)} 10:00`,
    endAt: `${day(1)} 17:00`,
    category: '科研',
    completed: 0,
  })
  add('todos', {
    title: '核对 3DGS 消融实验数据表格',
    date: day(2),
    deadline: '16:00',
    startAt: `${day(2)} 09:30`,
    endAt: `${day(2)} 16:00`,
    category: '科研',
    completed: 0,
  })

  ;['三维重建组会讨论', 'GeoAgent 代码评审', '项目里程碑同步', '下周文献预习'].forEach((title, k) =>
    add('schedule_events', {
      title,
      date: k === 3 ? day(now.getDay() === 0 ? -1 : 1) : today,
      time: ['09:30', '14:00', '16:30', '10:00'][k],
      source: ['科研', '项目', '项目', '学习'][k],
    }),
  )

  // Journals
  add('journal_entries', {
    date: today,
    title: '三维重建实验复盘与周计划',
    content: [
      '今天继续推进 [[Multi-Modal 3DGS 场景重建]] 的开源代码整理，复盘了 [[局部法向一致性约束抑制伪影]] 的消融表现。',
      '',
      '本周核心聚焦三件事：',
      '- 夯实 [[C++ / Open3D 点云工程训练]] 基础',
      '- 持续打磨 [[GeoAgent · MCP 多智能体插件]] 的工具编排能力',
      '- 用甘特图合理规划每天的深度工作时段。',
    ].join('\n'),
    tags: ['科研复盘', '周计划'],
    mood: 'Focused',
    updatedAt: today + ' 11:30:00',
  })
  add('journal_entries', {
    date: day(-1),
    title: 'MCP 多智能体工具编排思考',
    content: '复盘了 [[GeoAgent · MCP 多智能体插件]] 的工具路由延迟问题，将前置校验提前后显著降低了失败重试成本。',
    tags: ['AI Agent', '工程随笔'],
    mood: 'Calm',
    updatedAt: day(-1) + ' 21:15:00',
  })
}
