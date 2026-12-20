import { Action, FieldInput } from '../design-system/actions'
import { Button } from '@heroui/react'
import { useState } from 'react'
import { Plus, Trash2 } from 'lucide-react'
import { failure, type Data } from '../api'
import { useI18n } from '../i18n'

export default function ProfileEditor({
  profile,
  save,
}: {
  profile: Data
  save: (patch: Data) => Promise<void>
}) {
  const { t } = useI18n()
  const [status, set] = useState('')

  const sections = [
    [
      t('Core Identity', '基础身份'),
      {
        name: t('Full Name', '姓名'),
        gender: t('Gender', '性别'),
        ethnicity: t('Ethnicity', '民族'),
        politicalStatus: t('Affiliation', '政治面貌'),
        studentId: t('Student ID', '学号'),
      },
    ],
    [
      t('IDs & Contact Information', '证件号码与联系地址'),
      {
        idCard: t('National ID Number', '证件号码'),
        phone: t('Phone', '手机号'),
        email: t('Email', '邮箱'),
        registeredAddress: t('Registered Address', '户籍地址'),
        address: t('Current Address', '联系地址'),
        postalCode: t('Postal Code', '邮编'),
      },
    ],
    [
      t('Education & Skills', '教育与技能'),
      {
        university: t('University', '院校'),
        major: t('Major', '专业'),
        graduationYear: t('Graduation Year', '毕业年份'),
        gpa: 'GPA',
        skills: t('Skills (comma-separated)', '技能（逗号分隔）'),
        bio: t('Personal Bio', '个人简介'),
      },
    ],
  ] as const

  const lists = [
    [
      'education',
      t('Education History', '教育经历'),
      { school: t('Institution', '院校'), degree: t('Degree', '学历'), start: t('Start Year', '入学年份'), end: t('End Year', '毕业年份') },
    ],
    ['projects', t('Key Projects', '项目经历'), { title: t('Project Title', '项目名称'), result: t('Outcome / Impact', '项目成果') }],
    [
      'familyContacts',
      t('Emergency / Family Contacts', '家庭联系人'),
      { name: t('Name', '姓名'), relation: t('Relation', '关系'), phone: t('Phone', '联系电话') },
    ],
  ] as const

  async function commit(key: string, value: unknown) {
    set(t('Saving…', '保存中…'))
    try {
      await save({ [key]: value })
      set(t('Saved to Master Profile', '已保存至主档案'))
    } catch (e) {
      set(t('Save failed', '保存失败'))
      failure(e)
    }
  }
  return (
    <div className="profile">
      <small role="status">{status || t('Auto-saves on blur', '离开输入框时自动保存')}</small>
      {sections.map(([title, fields]) => (
        <div key={title}>
          <h2>{title}</h2>
          <div className="pairs">
            {Object.entries(fields).map(([k, label]) => (
              <label key={k}>
                {label}
                <FieldInput
                  key={JSON.stringify(profile[k])}
                  required={k === 'name'}
                  pattern={k === 'postalCode' ? '[0-9]{6}' : undefined}
                  type={['graduationYear', 'gpa'].includes(k) ? 'number' : k === 'email' ? 'email' : 'text'}
                  step="any"
                  defaultValue={k === 'skills' ? profile[k]?.join(', ') : (profile[k] ?? '')}
                  onBlur={(e) => {
                    const input = e.currentTarget,
                      v = input.value.trim()
                    if (!input.reportValidity() || input.defaultValue === input.value) return
                    commit(
                      k,
                      k === 'skills'
                        ? v
                            .split(/[,，、/]+/)
                            .map((x) => x.trim())
                            .filter(Boolean)
                        : input.type === 'number'
                          ? v
                            ? Number(v)
                            : null
                          : v,
                    )
                  }}
                />
              </label>
            ))}
          </div>
        </div>
      ))}
      {lists.map(([key, title, fields]) => {
        const list: Data[] = profile[key] ?? []
        return (
          <div key={key}>
            <h2>
              {title}
              <Button variant="ghost" size="sm" isIconOnly aria-label={t('Add ', '添加') + title} onPress={() => commit(key, [...list, {}])}>
                <Plus />
              </Button>
            </h2>
            {list.map((entry, i) => (
              <div className="pairs" key={i}>
                {Object.entries(fields).map(([k, label]) => (
                  <label key={k}>
                    {label}
                    <FieldInput
                      key={entry[k]}
                      defaultValue={entry[k] ?? ''}
                      onBlur={(e) => {
                        const v = e.currentTarget.value.trim()
                        if (v !== String(entry[k] ?? ''))
                          commit(
                            key,
                            list.map((r, j) => (j === i ? { ...r, [k]: v } : r)),
                          )
                      }}
                    />
                  </label>
                ))}
                <Action
                  aria-label={t('Delete ', '删除') + title}
                  onClick={() => {
                    if (confirm(t('Delete this record?', '确定删除此条记录？')))
                      commit(
                        key,
                        list.filter((_, j) => i !== j),
                      )
                  }}
                >
                  <Trash2 />
                </Action>
              </div>
            ))}
          </div>
        )
      })}
    </div>
  )
}
