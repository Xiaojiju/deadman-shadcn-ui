import { useState, type ButtonHTMLAttributes, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import i18n from '@/i18n'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, useNavigate, useSearch } from '@tanstack/react-router'
import {
  DndContext,
  KeyboardSensor,
  PointerSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core'
import {
  SortableContext,
  arrayMove,
  rectSortingStrategy,
  sortableKeyboardCoordinates,
  useSortable,
} from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { toast } from 'sonner'
import { definitionsApi, type FlowDefinitionDetail } from '@/api/process'
import { formatDateTime, cn } from '@/lib/utils'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { buttonVariants } from '@/components/ui/button-variants'
import { Dialog } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Textarea } from '@/components/ui/textarea'
import { useAuthority } from '@/api/authority'
import { BlockSkeleton } from '@/components/business/block-skeleton'
import { EmptyPanel } from '@/components/business/empty-panel'
import { MaterialIcon } from '@/components/business/material-icon'
import { PageHeader } from '@/components/business/page-header'
import { Forbidden } from '@/components/business/page-state'
import { SurfaceCard } from '@/components/business/surface-card'
import {
  EnvironmentPills,
  HostTagInput,
} from '@/features/process/form-choice-controls'
import {
  DEFAULT_ENVIRONMENT_OPTIONS,
  emptyFormSchema,
  parseFormSchema,
  SYSTEM_FIELD_META,
  type ProcessFormField,
  type ProcessFormFieldType,
  type ProcessFormOption,
  type ProcessFormSchema,
  type ProcessSystemControl,
} from '@/features/process/form-schema'

/** 画布字段上限，与设计稿左栏底部提示一致。 */
const FIELD_LIMIT = 30

type InspectorTab = 'field' | 'global'
type PaletteGroupId = 'inputs' | 'selection' | 'enterprise' | 'system'

type PaletteSpec = {
  type: ProcessFormFieldType
  label: string
  hint: string
  glyph: string
}

const SYSTEM_CONTROL_BY_TYPE: Partial<
  Record<ProcessFormFieldType, ProcessSystemControl>
> = {
  system_starter: 'STARTER',
  system_dept: 'DEPT',
  system_biz_no: 'BIZ_NO',
  system_biz_trigger: 'BIZ_TRIGGER',
}

/** 字段类型的文案键，展示和新建字段时再翻译，避免模块加载时写死语言。 */
const TYPE_LABEL: Record<ProcessFormFieldType, string> = {
  text: 'copy.field.text',
  textarea: 'copy.field.textarea',
  number: 'copy.field.number',
  amount: 'copy.field.amount',
  select: 'copy.field.select',
  radio: 'copy.field.radio',
  checkbox: 'copy.field.checkbox',
  datetime: 'copy.field.datetime',
  daterange: 'copy.field.daterange',
  department: 'copy.field.department',
  user: 'copy.field.user',
  file: 'copy.field.file',
  environment: 'copy.field.environment',
  hosts: 'copy.field.hosts',
  system_starter: 'copy.field.starter',
  system_dept: 'copy.field.dept',
  system_biz_no: 'copy.field.bizNo',
  system_biz_trigger: 'copy.field.trigger',
}

const TYPE_HINT: Partial<Record<ProcessFormFieldType, string>> = {
  text: 'copy.field.textHint',
  textarea: 'copy.field.textareaHint',
  number: 'copy.field.numberHint',
  amount: 'copy.field.amountHint',
  select: 'copy.field.selectHint',
  radio: 'copy.field.radioHint',
  checkbox: 'copy.field.checkboxHint',
  datetime: 'copy.field.datetimeHint',
  daterange: 'copy.field.daterangeHint',
  department: 'copy.field.departmentHint',
  user: 'copy.field.userHint',
  file: 'copy.field.fileHint',
  environment: 'copy.field.environmentHint',
  hosts: 'copy.field.hostsHint',
  system_starter: 'copy.field.starterHint',
  system_dept: 'copy.field.deptHint',
  system_biz_no: 'copy.field.bizNoHint',
  system_biz_trigger: 'copy.field.triggerHint',
}

const TYPE_GLYPH: Record<ProcessFormFieldType, string> = {
  text: 'short_text',
  textarea: 'notes',
  number: 'pin',
  amount: 'payments',
  select: 'arrow_drop_down_circle',
  radio: 'radio_button_checked',
  checkbox: 'check_box',
  datetime: 'calendar_month',
  daterange: 'date_range',
  department: 'account_tree',
  user: 'group',
  file: 'upload_file',
  environment: 'public',
  hosts: 'dns',
  system_starter: SYSTEM_FIELD_META.STARTER.glyph,
  system_dept: SYSTEM_FIELD_META.DEPT.glyph,
  system_biz_no: SYSTEM_FIELD_META.BIZ_NO.glyph,
  system_biz_trigger: SYSTEM_FIELD_META.BIZ_TRIGGER.glyph,
}

/** 左栏组件库，分组标题与设计稿 INPUTS / SELECTION / ENTERPRISE / SYSTEM 对齐。 */
const PALETTE: {
  id: PaletteGroupId
  title: string
  icon: string
  items: PaletteSpec[]
}[] = [
  {
    id: 'inputs',
    title: 'INPUTS',
    icon: 'text_fields',
    items: [
      {
        type: 'text',
        label: TYPE_LABEL.text,
        hint: TYPE_HINT.text ?? '',
        glyph: 'short_text',
      },
      {
        type: 'textarea',
        label: TYPE_LABEL.textarea,
        hint: TYPE_HINT.textarea ?? '',
        glyph: 'notes',
      },
      { type: 'number', label: TYPE_LABEL.number, hint: TYPE_HINT.number ?? '', glyph: 'pin' },
      {
        type: 'amount',
        label: TYPE_LABEL.amount,
        hint: TYPE_HINT.amount ?? '',
        glyph: 'payments',
      },
      {
        type: 'hosts',
        label: TYPE_LABEL.hosts,
        hint: TYPE_HINT.hosts ?? '',
        glyph: 'dns',
      },
    ],
  },
  {
    id: 'selection',
    title: 'SELECTION',
    icon: 'checklist',
    items: [
      {
        type: 'select',
        label: TYPE_LABEL.select,
        hint: TYPE_HINT.select ?? '',
        glyph: 'arrow_drop_down_circle',
      },
      {
        type: 'radio',
        label: TYPE_LABEL.radio,
        hint: TYPE_HINT.radio ?? '',
        glyph: 'radio_button_checked',
      },
      {
        type: 'checkbox',
        label: TYPE_LABEL.checkbox,
        hint: TYPE_HINT.checkbox ?? '',
        glyph: 'check_box',
      },
      {
        type: 'environment',
        label: TYPE_LABEL.environment,
        hint: TYPE_HINT.environment ?? '',
        glyph: 'public',
      },
      {
        type: 'datetime',
        label: TYPE_LABEL.datetime,
        hint: TYPE_HINT.datetime ?? '',
        glyph: 'calendar_month',
      },
    ],
  },
  {
    id: 'enterprise',
    title: 'ENTERPRISE',
    icon: 'apartment',
    items: [
      {
        type: 'department',
        label: TYPE_LABEL.department,
        hint: TYPE_HINT.department ?? '',
        glyph: 'account_tree',
      },
      {
        type: 'user',
        label: TYPE_LABEL.user,
        hint: TYPE_HINT.user ?? '',
        glyph: 'group',
      },
      {
        type: 'file',
        label: TYPE_LABEL.file,
        hint: TYPE_HINT.file ?? '',
        glyph: 'upload_file',
      },
    ],
  },
  {
    id: 'system',
    title: 'SYSTEM',
    icon: 'bolt',
    items: (Object.keys(SYSTEM_FIELD_META) as ProcessSystemControl[]).map(
      (control) => {
        const meta = SYSTEM_FIELD_META[control]
        return {
          type: meta.type,
          label: TYPE_LABEL[meta.type],
          hint: TYPE_HINT[meta.type] ?? meta.hint,
          glyph: meta.glyph,
        }
      }
    ),
  },
]

/**
 * 可视化审批表单编排工作台。
 * 读取路由 definitionId，加载流程定义上的 formSchemaJson，编辑后写回并关联。
 */
export function ProcessFormDesignerPage() {
  const { t } = useTranslation()
  const { canOpen, isPending: authPending } = useAuthority()
  const { definitionId } = useSearch({ from: '/_app/process/models/form' })
  const allowed = canOpen('/process/models/form')
  const detailQuery = useQuery({
    queryKey: ['process-definition', definitionId],
    queryFn: () => definitionsApi.get(definitionId!),
    enabled: Boolean(definitionId) && allowed,
  })
  const detail = detailQuery.data

  if (!authPending && !allowed) return <Forbidden />

  if (!definitionId) {
    return (
      <DesignerFrame
        definitionId={undefined}
        saveHint={t('copy.field.unbound')}
        hintTone='muted'
      >
        <SurfaceCard className='border border-border-light'>
          <EmptyPanel
            icon='account_tree'
            title={t('copy.field.enterTitle')}
            description={t('copy.field.enterHint')}
            action={
              <Link
                to='/process/models'
                className={buttonVariants({ variant: 'default' })}
              >
                {t('copy.field.goDefinitions')}
              </Link>
            }
          />
        </SurfaceCard>
      </DesignerFrame>
    )
  }

  if (detailQuery.isPending) {
    return (
      <DesignerFrame
        definitionId={definitionId}
        saveHint='正在加载流程定义'
        hintTone='pending'
      >
        <SurfaceCard className='border border-border-light p-space-md'>
          <BlockSkeleton rows={8} />
        </SurfaceCard>
      </DesignerFrame>
    )
  }

  if (detailQuery.isError || !detail) {
    return (
      <DesignerFrame
        definitionId={definitionId}
        saveHint='流程定义加载失败'
        hintTone='dirty'
      >
        <SurfaceCard className='border border-border-light'>
          <EmptyPanel
            icon='error'
            title='流程定义加载失败'
            description={
              detailQuery.error instanceof Error
                ? detailQuery.error.message
                : '请稍后重试'
            }
            action={
              <Button
                variant='outline'
                onClick={() => void detailQuery.refetch()}
              >
                重新加载
              </Button>
            }
          />
        </SurfaceCard>
      </DesignerFrame>
    )
  }

  return (
    <FormWorkbench
      key={definitionId}
      definitionId={definitionId}
      detail={detail}
    />
  )
}

/**
 * 定义加载完成后的三栏工作台。
 * 用挂载时的 schema 初始化，避免在 effect 里回写 state；换 definitionId 时由 key 重挂载。
 */
function FormWorkbench({
  definitionId,
  detail,
}: {
  definitionId: string
  detail: FlowDefinitionDetail
}) {
  const queryClient = useQueryClient()
  const navigate = useNavigate()
  const { wizard } = useSearch({ from: '/_app/process/models/form' })
  const [boot] = useState(() => readInitialSchema(detail))
  const [schema, setSchema] = useState(boot.schema)
  const [selectedKey, setSelectedKey] = useState(boot.selectedKey)
  const [keyDraft, setKeyDraft] = useState<{
    fieldKey: string
    value: string
  } | null>(null)
  const [dirty, setDirty] = useState(false)
  const [saveNote, setSaveNote] = useState(boot.note)
  const [tab, setTab] = useState<InspectorTab>('field')
  const [previewOpen, setPreviewOpen] = useState(false)
  const [clearOpen, setClearOpen] = useState(false)

  const readonly = detail.status !== 'DRAFT'
  const selected = schema.fields.find((field) => field.key === selectedKey)
  const conditionFields = schema.fields.filter((field) => field.conditionVar)
  const draftValue =
    keyDraft && selected && keyDraft.fieldKey === selected.key
      ? keyDraft.value
      : null
  /** 流程模型名称（写入 flow_definition.title / dsl.meta.title），与表单名称分开。 */
  const [processTitle, setProcessTitle] = useState(
    () => detail.title?.trim() || '未命名流程'
  )

  const saveMutation = useMutation({
    mutationFn: async () => {
      const nextProcessTitle = processTitle.trim()
      if (!nextProcessTitle) {
        throw new Error('请填写流程模型名称')
      }
      // 先把流程标题写回定义，再保存表单 Schema，避免列表仍显示「未命名流程」
      if (nextProcessTitle !== (detail.title ?? '').trim()) {
        await definitionsApi.update(definitionId, {
          ...detail.dsl,
          meta: {
            ...detail.dsl.meta,
            title: nextProcessTitle,
          },
        })
      }
      return definitionsApi.saveFormSchema(definitionId, JSON.stringify(schema))
    },
    onSuccess: (saved) => {
      const parsed = parseFormSchema(saved.formSchemaJson)
      if (parsed) {
        setSchema(parsed)
        setSelectedKey((current) =>
          parsed.fields.some((field) => field.key === current)
            ? current
            : parsed.fields[0]?.key
        )
      }
      setProcessTitle(saved.title?.trim() || processTitle.trim())
      setDirty(false)
      setSaveNote(
        `已保存并关联流程 ${formatDateTime(new Date().toISOString())}`
      )
      queryClient.setQueryData(['process-definition', definitionId], saved)
      queryClient.invalidateQueries({ queryKey: ['process-definitions'] })
      toast.success('表单已保存并关联流程')
      if (wizard === 'new') openWorkbench()
    },
    onError: (error: Error) => toast.error(error.message || '保存失败'),
  })

  function markDirty(next: ProcessFormSchema) {
    setSchema(next)
    setDirty(true)
    setSaveNote('有未保存更改')
  }

  function markProcessTitle(next: string) {
    setProcessTitle(next)
    setDirty(true)
    setSaveNote('有未保存更改')
  }

  /** 新建向导保存后，或顶栏跳过时，进入该定义的流程编排。 */
  function openWorkbench() {
    void navigate({
      to: '/process/models/workbench',
      search: definitionId ? { definitionId, mode: 'edit' } : { mode: 'edit' },
    })
  }

  /** 按字段 key 拖拽重排。只读画布不改顺序。 */
  function reorderFields(activeKey: string, overKey: string) {
    if (readonly || activeKey === overKey) return
    const oldIndex = schema.fields.findIndex((field) => field.key === activeKey)
    const newIndex = schema.fields.findIndex((field) => field.key === overKey)
    if (oldIndex < 0 || newIndex < 0) return
    markDirty({
      ...schema,
      fields: arrayMove(schema.fields, oldIndex, newIndex),
    })
  }

  /** 点选组件库追加字段，并生成不重复的 Field Key。 */
  function addField(type: ProcessFormFieldType) {
    if (readonly) return
    if (schema.fields.length >= FIELD_LIMIT) {
      toast.error(`字段已达上限 ${FIELD_LIMIT}`)
      return
    }
    const field = createField(type, schema.fields)
    markDirty({ ...schema, fields: [...schema.fields, field] })
    setSelectedKey(field.key)
    setTab('field')
  }

  function patchField(key: string, patch: Partial<ProcessFormField>) {
    if (readonly) return false
    let nextPatch = patch
    if (patch.key != null) {
      const nextKey = patch.key.trim()
      if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(nextKey)) {
        toast.error('Field Key 需以字母或下划线开头，仅含字母、数字和下划线')
        return false
      }
      if (
        schema.fields.some(
          (field) => field.key === nextKey && field.key !== key
        )
      ) {
        toast.error('Field Key 已存在')
        return false
      }
      nextPatch = { ...patch, key: nextKey }
      setSelectedKey(nextKey)
    }
    markDirty({
      ...schema,
      fields: schema.fields.map((field) =>
        field.key === key ? { ...field, ...nextPatch } : field
      ),
    })
    return true
  }

  function moveField(index: number, delta: -1 | 1) {
    if (readonly) return
    const target = index + delta
    if (target < 0 || target >= schema.fields.length) return
    const fields = [...schema.fields]
    const [item] = fields.splice(index, 1)
    if (!item) return
    fields.splice(target, 0, item)
    markDirty({ ...schema, fields })
  }

  function removeField(key: string) {
    if (readonly) return
    const fields = schema.fields.filter((field) => field.key !== key)
    markDirty({ ...schema, fields })
    setSelectedKey((current) => (current === key ? fields[0]?.key : current))
  }

  function clearCanvas() {
    if (readonly) return
    markDirty({ ...schema, fields: [] })
    setSelectedKey(undefined)
    setClearOpen(false)
  }

  function commitKey() {
    if (!selected || draftValue == null) return
    if (draftValue.trim() === selected.key) {
      setKeyDraft(null)
      return
    }
    if (patchField(selected.key, { key: draftValue })) setKeyDraft(null)
  }

  function save() {
    if (!definitionId) {
      toast.error('请先从流程定义列表进入表单编排')
      return
    }
    if (readonly) return
    if (!processTitle.trim()) {
      toast.error('请填写流程模型名称')
      return
    }
    if (!schema.title.trim()) {
      toast.error('请填写表单名称')
      setTab('global')
      return
    }
    const keys = schema.fields.map((field) => field.key)
    if (keys.some((key) => !key.trim()) || new Set(keys).size !== keys.length) {
      toast.error('存在空的或重复的 Field Key')
      return
    }
    if (schema.fields.some((field) => !field.label.trim())) {
      toast.error('每个字段都需要填写 Label')
      return
    }
    saveMutation.mutate()
  }

  const saveHint = readonly
    ? '非草稿仅可查看'
    : saveMutation.isPending
      ? '正在保存并关联流程'
      : saveNote

  return (
    <DesignerFrame
      definitionId={definitionId}
      saveHint={saveHint}
      hintTone={
        readonly
          ? 'muted'
          : saveMutation.isPending
            ? 'pending'
            : dirty
              ? 'dirty'
              : 'saved'
      }
      previewDisabled={false}
      saveDisabled={readonly || saveMutation.isPending}
      saving={saveMutation.isPending}
      onPreview={() => setPreviewOpen(true)}
      onSave={save}
    >
      {boot.broken ? (
        <p className='rounded-lg bg-status-warning-bg-light px-3 py-2 font-label-sm text-status-warning'>
          已保存的表单结构无法解析，当前从空白画布开始。保存后会覆盖原内容。
        </p>
      ) : null}
      <div className='flex flex-col items-start gap-space-md xl:flex-row'>
        <PaletteColumn
          count={schema.fields.length}
          disabled={readonly}
          onAdd={addField}
          onClear={() => setClearOpen(true)}
        />
        <CanvasColumn
          detail={detail}
          processTitle={processTitle}
          schema={schema}
          selectedKey={selectedKey}
          readonly={readonly}
          onProcessTitleChange={markProcessTitle}
          onTitleChange={(title) => markDirty({ ...schema, title })}
          onSelect={(key) => {
            setSelectedKey(key)
            setTab('field')
          }}
          onMove={moveField}
          onReorder={reorderFields}
          onRemove={removeField}
          onAddText={() => addField('text')}
        />
        <InspectorColumn
          tab={tab}
          onTabChange={setTab}
          detail={detail}
          processTitle={processTitle}
          schema={schema}
          field={selected}
          keyDraft={draftValue}
          readonly={readonly}
          conditionFields={conditionFields}
          onKeyDraft={(value) => {
            if (selected) setKeyDraft({ fieldKey: selected.key, value })
          }}
          onCommitKey={commitKey}
          onPatch={(patch) => {
            if (selected) patchField(selected.key, patch)
          }}
          onProcessTitleChange={markProcessTitle}
          onTitleChange={(title) => markDirty({ ...schema, title })}
          onRemove={() => {
            if (selected) removeField(selected.key)
          }}
        />
      </div>

      <Dialog
        open={previewOpen}
        onClose={() => setPreviewOpen(false)}
        title='预览表单'
        description={schema.title || '未命名表单'}
        className='max-w-2xl'
        footer={
          <Button variant='outline' onClick={() => setPreviewOpen(false)}>
            关闭
          </Button>
        }
      >
        <FormPreview schema={schema} />
      </Dialog>

      <Dialog
        open={clearOpen}
        onClose={() => setClearOpen(false)}
        title='清空画布'
        description='将移除当前全部字段，表单名称保留。清空后仍需点击「保存并关联流程」才会写回定义。'
        footer={
          <>
            <Button variant='outline' onClick={() => setClearOpen(false)}>
              取消
            </Button>
            <Button variant='destructive' onClick={clearCanvas}>
              清空
            </Button>
          </>
        }
      >
        <p className='font-body-sm text-foreground-muted-light'>
          当前共 {schema.fields.length} 个字段。此操作只影响本地画布。
        </p>
      </Dialog>
    </DesignerFrame>
  )
}

function DesignerFrame({
  definitionId,
  saveHint,
  hintTone,
  previewDisabled = true,
  saveDisabled = true,
  saving = false,
  onPreview,
  onSave,
  children,
}: {
  definitionId?: string
  saveHint: string
  hintTone: 'saved' | 'dirty' | 'pending' | 'muted'
  previewDisabled?: boolean
  saveDisabled?: boolean
  saving?: boolean
  onPreview?: () => void
  onSave?: () => void
  children: ReactNode
}) {
  return (
    <div className='flex flex-col gap-space-md'>
      <DesignerHeader
        definitionId={definitionId}
        saveHint={saveHint}
        hintTone={hintTone}
        previewDisabled={previewDisabled}
        saveDisabled={saveDisabled}
        saving={saving}
        onPreview={onPreview ?? (() => undefined)}
        onSave={onSave ?? (() => undefined)}
      />
      {children}
    </div>
  )
}

function DesignerHeader({
  definitionId,
  saveHint,
  hintTone,
  previewDisabled,
  saveDisabled,
  saving,
  onPreview,
  onSave,
}: {
  definitionId?: string
  saveHint: string
  hintTone: 'saved' | 'dirty' | 'pending' | 'muted'
  previewDisabled: boolean
  saveDisabled: boolean
  saving: boolean
  onPreview: () => void
  onSave: () => void
}) {
  const { wizard } = useSearch({ from: '/_app/process/models/form' })
  return (
    <PageHeader
      back={{ to: '/process/models', label: '返回流程定义列表' }}
      crumbs={[
        { label: '流程中心' },
        { label: '模型定义', to: '/process/models' },
        { label: '表单编排' },
      ]}
      title={i18n.t('copy.field.pageTitle')}
      badge={<Badge tone='brand'>Form Builder</Badge>}
      actions={
        <>
          <span
            className={cn(
              'inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 font-label-sm',
              hintTone === 'dirty' &&
                'bg-status-warning-bg-light text-status-warning',
              hintTone === 'pending' &&
                'bg-secondary-fixed text-on-secondary-fixed',
              hintTone === 'saved' &&
                'bg-status-success-bg-light text-status-success',
              hintTone === 'muted' &&
                'bg-surface-container-low text-foreground-muted-light'
            )}
          >
            <span
              className={cn(
                'size-1.5 rounded-full',
                hintTone === 'dirty' && 'bg-status-warning',
                hintTone === 'pending' && 'bg-secondary',
                hintTone === 'saved' && 'bg-status-success',
                hintTone === 'muted' && 'bg-outline-variant'
              )}
            />
            {saveHint}
          </span>
          {wizard === 'new' ? (
            <Link
              to='/process/models/workbench'
              search={
                definitionId ? { definitionId, mode: 'edit' } : { mode: 'edit' }
              }
              className={buttonVariants({ variant: 'outline' })}
            >
              <MaterialIcon name='account_tree' size={16} />
              跳过，进入流程编排
            </Link>
          ) : null}
          <Button
            variant='outline'
            disabled={previewDisabled}
            onClick={onPreview}
          >
            <MaterialIcon name='visibility' size={16} />
            预览表单
          </Button>
          <Button
            disabled={saveDisabled}
            isLoading={saving}
            onClick={onSave}
            leftIcon={<MaterialIcon name='save' size={16} />}
          >
            保存并关联流程
          </Button>
        </>
      }
    />
  )
}

function PaletteColumn({
  count,
  disabled,
  onAdd,
  onClear,
}: {
  count: number
  disabled: boolean
  onAdd: (type: ProcessFormFieldType) => void
  onClear: () => void
}) {
  const capped = count >= FIELD_LIMIT
  return (
    <SurfaceCard className='flex w-full shrink-0 flex-col gap-space-md border border-border-light p-space-md xl:sticky xl:top-4 xl:w-[330px] xl:max-h-[calc(100vh-6.5rem)] xl:overflow-y-auto'>
      <div className='flex items-center justify-between border-b border-border-light/60 pb-2'>
        <div>
          <h2 className='font-headline-sm'>{i18n.t('copy.field.library')}</h2>
          <p className='mt-0.5 font-label-sm text-foreground-muted-light'>
            {i18n.t('copy.field.libraryHint')}
          </p>
        </div>
        <MaterialIcon name='widgets' size={20} className='text-secondary' />
      </div>
      {PALETTE.map((group) => (
        <div key={group.id} className='flex flex-col gap-2'>
          <div className='flex items-center gap-1 px-1 font-label-sm tracking-wider text-foreground-muted-light uppercase'>
            <MaterialIcon name={group.icon} size={14} />
            {group.title}
          </div>
          {group.items.map((item) => (
            <button
              key={item.type}
              type='button'
              disabled={disabled || capped}
              onClick={() => onAdd(item.type)}
              className={cn(
                'group flex w-full items-center gap-2.5 rounded-lg p-2.5 text-left shadow-xs transition-all hover:translate-x-0.5 disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:translate-x-0',
                group.id === 'system'
                  ? 'bg-secondary-fixed/40 ring-1 ring-secondary/20 hover:bg-secondary-fixed'
                  : 'bg-surface-subtle-light hover:bg-surface-container'
              )}
            >
              <span className='flex size-8 shrink-0 items-center justify-center rounded-lg bg-surface-container-lowest text-secondary'>
                <MaterialIcon name={item.glyph} size={18} />
              </span>
              <span className='min-w-0 flex-1'>
                <span className='flex items-center gap-1'>
                  <span className='font-body-sm leading-snug'>
                    {i18n.t(item.label)}
                  </span>
                  {group.id === 'system' ? (
                    <Badge tone='brand' className='px-1.5 py-0 text-[10px]'>
                      {i18n.t('copy.field.system')}
                    </Badge>
                  ) : null}
                </span>
                <span className='block truncate font-label-sm text-foreground-muted-light'>
                  {i18n.t(item.hint)}
                </span>
              </span>
              <MaterialIcon
                name='add'
                size={18}
                className='text-outline-variant group-hover:text-secondary'
              />
            </button>
          ))}
        </div>
      ))}
      <div className='mt-auto flex items-center justify-between border-t border-border-light/60 pt-2 font-label-sm text-foreground-muted-light'>
        <span>
          字段上限：{count} / {FIELD_LIMIT}
        </span>
        <button
          type='button'
          className='text-secondary disabled:opacity-40'
          disabled={disabled || count === 0}
          onClick={onClear}
        >
          清空画布
        </button>
      </div>
    </SurfaceCard>
  )
}

function CanvasColumn({
  detail,
  processTitle,
  schema,
  selectedKey,
  readonly,
  onProcessTitleChange,
  onTitleChange,
  onSelect,
  onMove,
  onReorder,
  onRemove,
  onAddText,
}: {
  detail: FlowDefinitionDetail
  processTitle: string
  schema: ProcessFormSchema
  selectedKey?: string
  readonly: boolean
  onProcessTitleChange: (title: string) => void
  onTitleChange: (title: string) => void
  onSelect: (key: string) => void
  onMove: (index: number, delta: -1 | 1) => void
  onReorder: (activeKey: string, overKey: string) => void
  onRemove: (key: string) => void
  onAddText: () => void
}) {
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  )

  /** 松手后按字段 key 交换顺序；只读或未落到另一字段上时忽略。 */
  function onDragEnd(event: DragEndEvent) {
    if (readonly) return
    const { active, over } = event
    if (!over || active.id === over.id) return
    onReorder(String(active.id), String(over.id))
  }

  return (
    <div className='flex min-w-0 w-full flex-1 flex-col gap-space-md'>
      <SurfaceCard className='flex flex-col gap-space-md border border-border-light p-space-md'>
        <div className='flex flex-wrap items-start justify-between gap-2'>
          <div className='min-w-0'>
            <p className='font-label-sm text-foreground-muted-light'>
              当前关联流程
            </p>
            <p className='font-code-sm text-foreground-muted-light'>
              {detail.defKey} · v{detail.version}
            </p>
          </div>
          <Badge tone={statusTone(detail.status)}>
            {statusLabel(detail.status)}
          </Badge>
        </div>
        {readonly ? (
          <p className='rounded-lg bg-surface-container-low px-3 py-2 font-label-sm text-foreground-muted-light'>
            当前定义不是草稿，表单只可查看。修改请先在定义列表基于该版本复制草稿。
          </p>
        ) : null}
        <div className='flex flex-col gap-1.5'>
          <Label htmlFor='process-model-title'>
            流程模型名称 <span className='text-status-destructive'>*</span>
          </Label>
          <Input
            id='process-model-title'
            value={processTitle}
            disabled={readonly}
            maxLength={64}
            placeholder='例如：员工请假申请'
            onChange={(event) => onProcessTitleChange(event.target.value)}
          />
        </div>
        <div className='flex flex-col gap-1.5'>
          <Label htmlFor='form-canvas-title'>表单名称</Label>
          <Input
            id='form-canvas-title'
            value={schema.title}
            disabled={readonly}
            placeholder='例如：请假申请表单'
            onChange={(event) => onTitleChange(event.target.value)}
          />
        </div>
      </SurfaceCard>

      <SurfaceCard className='flex flex-col gap-space-md border border-border-light p-space-md'>
        {schema.fields.length === 0 ? (
          <EmptyPanel
            dense
            icon='dashboard_customize'
            title='画布还是空的'
            description='从左侧组件库点选字段，或使用下方添加区放入一个单行文本。'
          />
        ) : (
          <>
            {!readonly && schema.fields.length > 1 ? (
              <p className='font-label-sm text-foreground-muted-light'>
                拖拽字段左侧手柄调整顺序
              </p>
            ) : null}
            <DndContext
              sensors={sensors}
              collisionDetection={closestCenter}
              onDragEnd={onDragEnd}
            >
              <SortableContext
                items={schema.fields.map((field) => field.key)}
                strategy={rectSortingStrategy}
              >
                <div className='grid grid-cols-1 gap-3 md:grid-cols-2'>
                  {schema.fields.map((field, index) => (
                    <SortableFieldCard
                      key={field.key}
                      field={field}
                      index={index}
                      total={schema.fields.length}
                      selected={field.key === selectedKey}
                      readonly={readonly}
                      onSelect={() => onSelect(field.key)}
                      onMove={(delta) => onMove(index, delta)}
                      onRemove={() => onRemove(field.key)}
                    />
                  ))}
                </div>
              </SortableContext>
            </DndContext>
          </>
        )}
        <button
          type='button'
          disabled={readonly || schema.fields.length >= FIELD_LIMIT}
          onClick={onAddText}
          className='group flex w-full flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-border-light bg-surface-container-low/40 py-6 text-foreground-muted-light transition-colors hover:bg-surface-container-high/60 hover:text-secondary disabled:cursor-not-allowed disabled:opacity-50'
        >
          <span className='flex size-10 items-center justify-center rounded-full bg-surface-container-lowest shadow-xs transition-colors group-hover:bg-secondary group-hover:text-on-secondary'>
            <MaterialIcon name='add' size={22} />
          </span>
          <span className='font-body-md-medium text-on-surface'>
            点击添加单行文本
          </span>
          <span className='font-label-sm'>也可以从左侧组件库选择其他控件</span>
        </button>
      </SurfaceCard>
    </div>
  )
}

/** 画布上的可排序字段。只读时禁用拖拽，半行字段仍只占一列。 */
function SortableFieldCard({
  field,
  readonly,
  ...rest
}: {
  field: ProcessFormField
  index: number
  total: number
  selected: boolean
  readonly: boolean
  onSelect: () => void
  onMove: (delta: -1 | 1) => void
  onRemove: () => void
}) {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: field.key, disabled: readonly })
  return (
    <div
      ref={setNodeRef}
      style={{
        transform: CSS.Transform.toString(transform),
        transition,
      }}
      className={cn(
        'min-w-0',
        field.width === 'half' ? 'md:col-span-1' : 'md:col-span-2',
        isDragging && 'relative z-10 opacity-70'
      )}
    >
      <FieldCard
        field={field}
        readonly={readonly}
        handleProps={
          readonly
            ? undefined
            : ({
                ...attributes,
                ...listeners,
              } as ButtonHTMLAttributes<HTMLButtonElement>)
        }
        {...rest}
      />
    </div>
  )
}

function FieldCard({
  field,
  index,
  total,
  selected,
  readonly,
  handleProps,
  onSelect,
  onMove,
  onRemove,
}: {
  field: ProcessFormField
  index: number
  total: number
  selected: boolean
  readonly: boolean
  handleProps?: ButtonHTMLAttributes<HTMLButtonElement>
  onSelect: () => void
  onMove: (delta: -1 | 1) => void
  onRemove: () => void
}) {
  const system = isSystemType(field.type)
  return (
    <div
      role='button'
      tabIndex={0}
      onClick={onSelect}
      onKeyDown={(event) => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault()
          onSelect()
        }
      }}
      className={cn(
        'flex h-full cursor-pointer flex-col gap-3 rounded-xl border p-3 text-left transition-colors',
        selected
          ? 'border-secondary bg-secondary-fixed/20 ring-1 ring-secondary/30'
          : 'border-border-light bg-surface-container-lowest hover:border-secondary/40'
      )}
    >
      <div className='flex items-start justify-between gap-2'>
        <div className='flex min-w-0 items-center gap-2'>
          <Button
            size='icon'
            variant='ghost'
            aria-label='拖拽排序'
            disabled={readonly}
            className={cn(!readonly && 'cursor-grab active:cursor-grabbing')}
            {...handleProps}
            onClick={(event) => event.stopPropagation()}
          >
            <MaterialIcon name='drag_indicator' size={16} />
          </Button>
          <span className='flex size-8 shrink-0 items-center justify-center rounded-lg bg-surface-container-low text-secondary'>
            <MaterialIcon name={TYPE_GLYPH[field.type]} size={18} />
          </span>
          <span className='min-w-0'>
            <span className='flex flex-wrap items-center gap-1'>
              <span className='truncate font-body-sm font-medium text-on-surface'>
                {index + 1}. {field.label || i18n.t('copy.field.unnamed')}
              </span>
              {field.required ? (
                <span className='text-status-destructive' aria-hidden>
                  *
                </span>
              ) : null}
              {system ? (
                <Badge tone='brand' className='px-1.5 py-0 text-[10px]'>
                  {i18n.t('copy.field.system')}
                </Badge>
              ) : null}
            </span>
            <span className='block truncate font-label-sm text-foreground-muted-light'>
              {i18n.t(TYPE_LABEL[field.type])} · {field.key}
            </span>
          </span>
        </div>
        <div
          className='flex shrink-0 items-center'
          onClick={(event) => event.stopPropagation()}
        >
          <Button
            size='icon'
            variant='ghost'
            aria-label='上移'
            disabled={readonly || index === 0}
            onClick={() => onMove(-1)}
          >
            <MaterialIcon name='arrow_upward' size={16} />
          </Button>
          <Button
            size='icon'
            variant='ghost'
            aria-label='下移'
            disabled={readonly || index === total - 1}
            onClick={() => onMove(1)}
          >
            <MaterialIcon name='arrow_downward' size={16} />
          </Button>
          <Button
            size='icon'
            variant='ghost'
            aria-label='删除字段'
            disabled={readonly}
            onClick={onRemove}
          >
            <MaterialIcon name='delete' size={16} />
          </Button>
        </div>
      </div>
      <div className='pointer-events-none'>
        <FieldControlPreview field={field} />
      </div>
    </div>
  )
}

function InspectorColumn({
  tab,
  onTabChange,
  detail,
  processTitle,
  schema,
  field,
  keyDraft,
  readonly,
  conditionFields,
  onKeyDraft,
  onCommitKey,
  onPatch,
  onProcessTitleChange,
  onTitleChange,
  onRemove,
}: {
  tab: InspectorTab
  onTabChange: (tab: InspectorTab) => void
  detail: FlowDefinitionDetail
  processTitle: string
  schema: ProcessFormSchema
  field?: ProcessFormField
  keyDraft: string | null
  readonly: boolean
  conditionFields: ProcessFormField[]
  onKeyDraft: (value: string) => void
  onCommitKey: () => void
  onPatch: (patch: Partial<ProcessFormField>) => void
  onProcessTitleChange: (title: string) => void
  onTitleChange: (title: string) => void
  onRemove: () => void
}) {
  return (
    <SurfaceCard className='flex w-full shrink-0 flex-col gap-space-md border border-border-light p-space-md xl:sticky xl:top-4 xl:w-[330px] xl:max-h-[calc(100vh-6.5rem)] xl:overflow-y-auto'>
      <Tabs
        value={tab}
        onValueChange={(value) => onTabChange(value as InspectorTab)}
      >
        <TabsList className='grid w-full grid-cols-2'>
          <TabsTrigger value='field'>当前字段属性</TabsTrigger>
          <TabsTrigger value='global'>表单全局配置</TabsTrigger>
        </TabsList>
        <TabsContent value='field' className='mt-3'>
          {field ? (
            <FieldProperties
              field={field}
              keyDraft={keyDraft}
              readonly={readonly}
              onKeyDraft={onKeyDraft}
              onCommitKey={onCommitKey}
              onPatch={onPatch}
              onRemove={onRemove}
            />
          ) : (
            <EmptyPanel
              dense
              icon='edit_note'
              title='未选中字段'
              description='在中间画布点选一个字段后，可修改 Label、Key、必填和宽度。'
            />
          )}
        </TabsContent>
        <TabsContent value='global' className='mt-3 flex flex-col gap-4'>
          <div className='flex flex-col gap-1.5'>
            <Label htmlFor='form-global-process-title'>
              流程模型名称 <span className='text-status-destructive'>*</span>
            </Label>
            <Input
              id='form-global-process-title'
              value={processTitle}
              disabled={readonly}
              maxLength={64}
              placeholder='例如：员工请假申请'
              onChange={(event) => onProcessTitleChange(event.target.value)}
            />
          </div>
          <div className='flex flex-col gap-1.5'>
            <Label htmlFor='form-global-title'>表单名称</Label>
            <Input
              id='form-global-title'
              value={schema.title}
              disabled={readonly}
              onChange={(event) => onTitleChange(event.target.value)}
            />
          </div>
          <div className='flex flex-col gap-1 rounded-lg border border-border-light/60 bg-surface-container-low px-3 py-2.5'>
            <span className='font-label-sm text-foreground-muted-light'>
              关联流程
            </span>
            <span className='font-body-sm font-medium text-on-surface'>
              {processTitle.trim() || detail.title}
            </span>
            <span className='font-code-sm text-foreground-muted-light'>
              {detail.defKey} · {statusLabel(detail.status)} · v{detail.version}
            </span>
          </div>
          <p className='font-body-sm text-foreground-muted-light'>
            字段 {schema.fields.length} / {FIELD_LIMIT}
            。保存后写入该定义的 formSchemaJson，发起实例时按 Field Key 收集值。
          </p>
          <div className='flex flex-col gap-2'>
            <span className='font-label-sm text-foreground-muted-light'>
              条件变量
            </span>
            {conditionFields.length === 0 ? (
              <p className='font-body-sm text-foreground-muted-light'>
                尚未标记条件变量。打开字段的「条件变量」后，可在流程网关里引用该
                Key。
              </p>
            ) : (
              <ul className='flex flex-col gap-1.5'>
                {conditionFields.map((item) => (
                  <li
                    key={item.key}
                    className='flex items-center justify-between gap-2 rounded-md bg-surface-subtle-light px-2 py-1.5'
                  >
                    <span className='truncate font-body-sm'>{item.label}</span>
                    <span className='shrink-0 font-code-sm text-foreground-muted-light'>
                      {item.key}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </TabsContent>
      </Tabs>
    </SurfaceCard>
  )
}

function FieldProperties({
  field,
  keyDraft,
  readonly,
  onKeyDraft,
  onCommitKey,
  onPatch,
  onRemove,
}: {
  field: ProcessFormField
  keyDraft: string | null
  readonly: boolean
  onKeyDraft: (value: string) => void
  onCommitKey: () => void
  onPatch: (patch: Partial<ProcessFormField>) => void
  onRemove: () => void
}) {
  const system = isSystemType(field.type)
  const withOptions = needsOptions(field.type)
  return (
    <div className='flex flex-col gap-4'>
      <div className='flex flex-col gap-1.5'>
        <Label htmlFor='field-label'>Label</Label>
        <Input
          id='field-label'
          value={field.label}
          disabled={readonly}
          onChange={(event) => onPatch({ label: event.target.value })}
        />
      </div>
      <div className='flex flex-col gap-1.5'>
        <Label htmlFor='field-key'>Field Key</Label>
        <Input
          id='field-key'
          value={keyDraft ?? field.key}
          disabled={readonly}
          spellCheck={false}
          onChange={(event) => onKeyDraft(event.target.value)}
          onBlur={onCommitKey}
          onKeyDown={(event) => {
            if (event.key === 'Enter') {
              event.currentTarget.blur()
            }
          }}
        />
        <p className='font-label-sm text-foreground-muted-light'>
          发起时作为 formJson 的键，失焦后校验唯一性。
        </p>
      </div>
      <div className='flex flex-col gap-1.5'>
        <Label htmlFor='field-placeholder'>Placeholder</Label>
        <Input
          id='field-placeholder'
          value={field.placeholder ?? ''}
          disabled={readonly}
          onChange={(event) => onPatch({ placeholder: event.target.value })}
        />
      </div>
      {withOptions ? (
        <OptionEditor
          options={field.options ?? []}
          readonly={readonly}
          onChange={(options) => onPatch({ options })}
        />
      ) : null}
      <SwitchRow
        id='field-required'
        label='必填'
        hint='发起审批时必须填写'
        checked={Boolean(field.required)}
        disabled={readonly}
        onCheckedChange={(required) => onPatch({ required })}
      />
      <div className='flex flex-col gap-1.5'>
        <span className='text-sm leading-5 font-medium'>宽度</span>
        <div className='flex gap-1 rounded-lg border border-border-light/50 bg-surface-subtle-light p-1'>
          {(
            [
              ['full', '整行 full'],
              ['half', '半行 half'],
            ] as const
          ).map(([width, label]) => {
            const active = (field.width ?? 'full') === width
            return (
              <button
                key={width}
                type='button'
                disabled={readonly}
                onClick={() => onPatch({ width })}
                className={cn(
                  'flex-1 rounded-md px-2 py-1 font-label-sm disabled:opacity-50',
                  active
                    ? 'bg-surface-container-lowest text-secondary shadow-xs'
                    : 'text-foreground-muted-light hover:text-on-surface'
                )}
              >
                {label}
              </button>
            )
          })}
        </div>
      </div>
      <SwitchRow
        id='field-condition'
        label='条件变量'
        hint='可作为流程网关条件引用'
        checked={Boolean(field.conditionVar)}
        disabled={readonly}
        onCheckedChange={(conditionVar) => onPatch({ conditionVar })}
      />
      {system ? (
        <div className='flex flex-col gap-1.5'>
          <Label htmlFor='field-trigger'>业务触发条件</Label>
          <Input
            id='field-trigger'
            value={field.triggerEvent ?? ''}
            disabled={readonly}
            placeholder='事件码或表达式，例如 amount > 10000'
            onChange={(event) =>
              onPatch({ triggerEvent: event.target.value || null })
            }
          />
          <p className='font-label-sm text-foreground-muted-light'>
            {
              SYSTEM_FIELD_META[systemControlOf(field.type) ?? 'BIZ_TRIGGER']
                .hint
            }
            。审批通过后按该条件触发对应业务事件。
          </p>
        </div>
      ) : null}
      <Button variant='destructive' disabled={readonly} onClick={onRemove}>
        <MaterialIcon name='delete' size={16} />
        移除字段
      </Button>
    </div>
  )
}

function OptionEditor({
  options,
  readonly,
  onChange,
}: {
  options: ProcessFormOption[]
  readonly: boolean
  onChange: (options: ProcessFormOption[]) => void
}) {
  return (
    <div className='flex flex-col gap-2'>
      <div className='flex items-center justify-between gap-2'>
        <span className='text-sm leading-5 font-medium'>选项列表</span>
        <Button
          size='sm'
          variant='ghost'
          disabled={readonly}
          onClick={() => {
            const index = options.length + 1
            onChange([
              ...options,
              {
                label: `选项${index}`,
                value: uniqueOptionValue(options, index),
              },
            ])
          }}
        >
          添加选项
        </Button>
      </div>
      {options.length === 0 ? (
        <p className='font-label-sm text-foreground-muted-light'>
          还没有选项。
        </p>
      ) : (
        options.map((option, index) => (
          <div key={index} className='flex items-center gap-2'>
            <Input
              value={option.label}
              disabled={readonly}
              aria-label={`选项 ${index + 1} 显示名`}
              placeholder='显示名'
              onChange={(event) =>
                onChange(
                  options.map((item, itemIndex) =>
                    itemIndex === index
                      ? { ...item, label: event.target.value }
                      : item
                  )
                )
              }
            />
            <Input
              value={option.value}
              disabled={readonly}
              aria-label={`选项 ${index + 1} 值`}
              placeholder='值'
              onChange={(event) =>
                onChange(
                  options.map((item, itemIndex) =>
                    itemIndex === index
                      ? { ...item, value: event.target.value }
                      : item
                  )
                )
              }
            />
            <Button
              size='icon'
              variant='ghost'
              aria-label='删除选项'
              disabled={readonly}
              onClick={() =>
                onChange(options.filter((_, itemIndex) => itemIndex !== index))
              }
            >
              <MaterialIcon name='close' size={16} />
            </Button>
          </div>
        ))
      )}
    </div>
  )
}

function SwitchRow({
  id,
  label,
  hint,
  checked,
  disabled,
  onCheckedChange,
}: {
  id: string
  label: string
  hint: string
  checked: boolean
  disabled?: boolean
  onCheckedChange: (value: boolean) => void
}) {
  return (
    <div className='flex items-center justify-between gap-3 rounded-lg border border-border-light/60 px-3 py-2'>
      <div className='min-w-0'>
        <Label htmlFor={id}>{label}</Label>
        <p className='font-label-sm text-foreground-muted-light'>{hint}</p>
      </div>
      <Switch
        id={id}
        checked={checked}
        disabled={disabled}
        onCheckedChange={onCheckedChange}
      />
    </div>
  )
}

/** 按字段类型渲染只读预览，画布和预览弹窗共用。 */
function FieldControlPreview({ field }: { field: ProcessFormField }) {
  const placeholder = field.placeholder || i18n.t(TYPE_LABEL[field.type])
  if (field.type === 'textarea') {
    return (
      <Textarea
        value=''
        readOnly
        placeholder={placeholder}
        className='min-h-20'
      />
    )
  }
  if (field.type === 'select') {
    return (
      <div className='flex h-9 items-center justify-between rounded-md border border-input bg-transparent px-3 text-sm text-muted-foreground'>
        <span className='truncate'>{placeholder}</span>
        <MaterialIcon name='expand_more' size={18} />
      </div>
    )
  }
  if (field.type === 'environment') {
    const options = field.options ?? []
    return (
      <EnvironmentPills
        options={options}
        value={options[0]?.value}
        disabled
      />
    )
  }
  if (field.type === 'hosts') {
    return (
      <HostTagInput
        value={['prod-k8s-node-01', 'rds-mysql-core-ro']}
        placeholder={placeholder}
        disabled
      />
    )
  }
  if (field.type === 'radio' || field.type === 'checkbox') {
    const options = field.options ?? []
    if (options.length === 0) {
      return (
        <p className='font-label-sm text-foreground-muted-light'>未配置选项</p>
      )
    }
    return (
      <div className='flex flex-col gap-1.5'>
        {options.map((option) => (
          <span
            key={option.value}
            className='inline-flex items-center gap-2 font-body-sm text-on-surface'
          >
            <span
              className={cn(
                'size-3.5 border border-border',
                field.type === 'radio' ? 'rounded-full' : 'rounded-[3px]'
              )}
            />
            {option.label || option.value}
          </span>
        ))}
      </div>
    )
  }
  if (field.type === 'datetime' || field.type === 'daterange') {
    return (
      <div className='flex h-9 items-center gap-2 rounded-md border border-input bg-transparent px-3 text-sm text-muted-foreground'>
        <MaterialIcon name={TYPE_GLYPH[field.type]} size={16} />
        <span className='truncate'>{placeholder}</span>
      </div>
    )
  }
  if (field.type === 'department' || field.type === 'user') {
    return (
      <div className='flex h-9 items-center justify-between rounded-md border border-dashed border-border bg-surface-container-low px-3 text-sm text-muted-foreground'>
        <span className='truncate'>
          {placeholder || i18n.t(TYPE_LABEL[field.type])}
        </span>
        <MaterialIcon name={TYPE_GLYPH[field.type]} size={16} />
      </div>
    )
  }
  if (field.type === 'file') {
    return (
      <div className='flex flex-col items-center gap-1 rounded-lg border border-dashed border-border-light bg-surface-container-low/70 px-3 py-4 text-foreground-muted-light'>
        <MaterialIcon name='upload_file' size={20} />
        <span className='font-label-sm'>{placeholder || '点击或拖拽上传'}</span>
      </div>
    )
  }
  if (isSystemType(field.type)) {
    return (
      <div className='rounded-lg bg-secondary-fixed/30 px-3 py-2'>
        <p className='font-body-sm text-on-secondary-fixed'>{placeholder}</p>
        {field.triggerEvent ? (
          <p className='mt-1 font-code-sm text-foreground-muted-light'>
            {field.triggerEvent}
          </p>
        ) : null}
      </div>
    )
  }
  return (
    <div className='relative'>
      {field.type === 'amount' ? (
        <span className='pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 font-body-sm text-foreground-muted-light'>
          ¥
        </span>
      ) : null}
      <Input
        readOnly
        value=''
        placeholder={placeholder}
        className={field.type === 'amount' ? 'pl-7' : undefined}
      />
    </div>
  )
}

function FormPreview({ schema }: { schema: ProcessFormSchema }) {
  if (schema.fields.length === 0) {
    return (
      <p className='font-body-sm text-foreground-muted-light'>
        画布上还没有字段。
      </p>
    )
  }
  return (
    <div className='grid grid-cols-1 gap-4 sm:grid-cols-2'>
      {schema.fields.map((field) => (
        <div
          key={field.key}
          className={cn(
            'flex flex-col gap-1.5',
            field.width === 'half' ? 'sm:col-span-1' : 'sm:col-span-2'
          )}
        >
          <span className='text-sm leading-5 font-medium'>
            {field.label || i18n.t('copy.field.unnamed')}
            {field.required ? (
              <span className='ml-0.5 text-status-destructive'>*</span>
            ) : null}
          </span>
          <FieldControlPreview field={field} />
        </div>
      ))}
    </div>
  )
}

/** 新建字段：系统控件带上 systemControl；目标环境预填设计稿选项，其余选项类由编排者自行添加。 */
function createField(
  type: ProcessFormFieldType,
  existing: ProcessFormField[]
): ProcessFormField {
  const system = SYSTEM_CONTROL_BY_TYPE[type] ?? null
  const hintKey = TYPE_HINT[type]
  return {
    key: uniqueFieldKey(type, existing),
    label: i18n.t(TYPE_LABEL[type]),
    type,
    required: false,
    placeholder: hintKey ? i18n.t(hintKey) : '',
    width: 'full',
    conditionVar: false,
    options:
      type === 'environment'
        ? DEFAULT_ENVIRONMENT_OPTIONS.map((option) => ({ ...option }))
        : needsOptions(type)
          ? []
          : undefined,
    systemControl: system,
    triggerEvent: null,
  }
}

function uniqueFieldKey(
  type: ProcessFormFieldType,
  existing: ProcessFormField[]
) {
  const used = new Set(existing.map((field) => field.key))
  let index = existing.filter((field) => field.type === type).length + 1
  let key = `${type}_${index}`
  while (used.has(key)) {
    index += 1
    key = `${type}_${index}`
  }
  return key
}

function uniqueOptionValue(options: ProcessFormOption[], start: number) {
  const used = new Set(options.map((option) => option.value))
  let index = start
  let value = `option_${index}`
  while (used.has(value)) {
    index += 1
    value = `option_${index}`
  }
  return value
}

function needsOptions(type: ProcessFormFieldType) {
  return (
    type === 'select' ||
    type === 'radio' ||
    type === 'checkbox' ||
    type === 'environment'
  )
}

function isSystemType(type: ProcessFormFieldType) {
  return type.startsWith('system_')
}

function systemControlOf(type: ProcessFormFieldType) {
  return SYSTEM_CONTROL_BY_TYPE[type]
}

/** 进入工作台时解析已保存 schema；解析失败则从空白画布开始。 */
function readInitialSchema(detail: FlowDefinitionDetail) {
  const parsed = parseFormSchema(detail.formSchemaJson)
  return {
    schema: parsed ?? emptyFormSchema(defaultFormTitle(detail.title)),
    selectedKey: parsed?.fields[0]?.key,
    broken: Boolean(detail.formSchemaJson?.trim() && !parsed),
    note: parsed ? '已与流程定义同步' : '尚未关联表单，保存后写入流程定义',
  }
}

function defaultFormTitle(processTitle: string) {
  const title = processTitle.trim() || '未命名'
  return title.endsWith('表单') ? title : `${title}表单`
}

function statusLabel(status: string) {
  if (status === 'DRAFT') return '草稿'
  if (status === 'PUBLISHED') return '已发布'
  if (status === 'DEPRECATED') return '已废弃'
  return status
}

function statusTone(
  status: string
): 'default' | 'success' | 'warning' | 'destructive' | 'brand' {
  if (status === 'PUBLISHED') return 'success'
  if (status === 'DRAFT') return 'warning'
  if (status === 'DEPRECATED') return 'destructive'
  return 'default'
}
