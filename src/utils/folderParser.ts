import type { Data } from '../api'
const datePattern = /(?<!\d)((?:19|20)\d\d)(?:[-.年](\d{1,2})(?:(?:[-.月](\d{1,2})日?)|月?)|(\d{2}))(?!\d)/
function parseDate(value: string) {
  const m = value.match(datePattern)
  if (!m) return ''
  const date = [m[1], (m[2] || m[4]).padStart(2, '0'), (m[3] || '1').padStart(2, '0')].join('-')
  const d = new Date(date)
  return !isNaN(d.getTime()) && d.toISOString().startsWith(date) ? date : ''
}
const identity = /身份证|学生证|护照|驾驶证|社保卡|医保卡|银行卡|证件/
const rules = [
  [/论文|专利|软著|奖学金|成绩单|学术|保研|科研/, /学术|科研|论文|软著/],
  [/英语|四级|六级|CET|雅思|托福|普通话|日语|语言/i, /语言|英语|外语/],
  [/竞赛|比赛|奖|杯|挑战赛|蓝桥|ACM|数学建模/i, /竞赛|比赛|获奖/],
]
export function parseFolder(files: File[], groups: Data[]) {
  return files.flatMap((file) => {
    const path = file.webkitRelativePath || file.name,
      parts = path.split('/')
    if (
      parts.some((s) => /^\.|^(Thumbs\.db|desktop\.ini)$/i.test(s)) ||
      !/\.(png|jpe?g|webp|gif|pdf|docx?|xlsx?|pptx?|txt|csv)$/i.test(file.name)
    )
      return []
    const base = parts.pop()!.replace(/\.[^.]+$/, '')
    const dirs = parts.reverse(),
      folder = dirs[0] || '',
      sources = [base, ...dirs]
    const isId = sources.some((s) => identity.test(s))
    const exact = groups.find((g) => g.id > 3 && g.id !== 7 && folder === g.name)
    const rule = sources.map((s) => rules.find(([r]) => r.test(s))).find(Boolean)
    const match = rule && groups.find((g) => g.id > 3 && g.id !== 7 && rule[1].test(g.name))
    const custom =
      dirs.length > 1 &&
      /^[\p{L}][\p{L}\d ·&_-]{1,23}$/u.test(folder) &&
      !/^(材料|文件|证书|荣誉|扫描件|附件|原件|图片|复印件|其他|未分类|证书荣誉|PDF|documents?)$/i.test(folder) &&
      (!rules.some(([r]) => r.test(folder)) || /奖学金|专利|软著|社会实践/.test(folder))
    const group = isId
      ? groups.find((g) => g.id === 7)
      : exact || (custom ? undefined : match || groups.find((g) => g.id === 3))
    const groupName = group?.name || (isId ? '证件卡包' : custom ? folder : '证书荣誉')
    const issueDate = sources.map(parseDate).find(Boolean) || ''
    const name =
      (parseDate(base) && base.match(datePattern)?.index === 0
        ? base.replace(datePattern, '').replace(/^[-_ .、]+/, '')
        : base) || base
    const level = [...new Set(path.match(/国家级|省级|市级|校级|院级|特等奖|[一二三]等奖|[金银铜]奖/g))].join(' · ')
    const issuer =
      sources
        .map(
          (s) =>
            s.match(
              /教育部教育考试院|教育部|人力资源和社会保障部|国家知识产权局|中国版权保护中心|中国计算机学会|[\u4e00-\u9fa5]{2,12}(?:大学|学院|协会|教育厅|教育局|委员会|公安局|银行)/,
            )?.[0],
        )
        .find(Boolean) || ''
    const blocked = file.size > 30 * 1024 * 1024
    return [
      {
        file,
        name,
        level,
        issuer,
        issueDate,
        type: isId ? 'id_card' : 'certificate',
        groupName: String(groupName),
        groupId: group?.id as number | undefined,
        checked: !blocked,
        blocked,
        error: blocked ? '超过 30 MB' : '',
        filePath: '',
      },
    ]
  })
}
