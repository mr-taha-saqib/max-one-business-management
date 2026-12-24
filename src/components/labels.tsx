'use client';

import {
  BatteryCharging, CircleAlert, CircleCheck, CircleDashed, CirclePause, CirclePlay, Clock, CodeXml, Handshake, HardHat, Hotel, KeyRound, ShoppingBag, Truck, X, type LucideIcon,
} from 'lucide-react';
import { useI18n } from '@/lib/i18n';
import type { ApprovalStatus, Priority, Profile, ProjectStatus, ReportStatus, Section, TaskStatus } from '@/lib/types';
import { useData } from '@/lib/store';
import { Avatar, Badge, cx, type Tone } from './ui/basics';

export const SECTION_ICONS: Record<string, LucideIcon> = {
  construction: HardHat, 'real-estate': KeyRound, logistics: Truck, retail: ShoppingBag,
  hospitality: Hotel, technology: CodeXml, energy: BatteryCharging, consulting: Handshake,
};

export function useSectionName() {
  const { lang } = useI18n();
  return (s: Section | undefined) => (s ? (lang === 'pl' ? s.name_pl : s.name_en) : '');
}

const projectStatus: Record<ProjectStatus, [Tone, LucideIcon]> = {
  planned: ['neutral', CircleDashed], active: ['info', CirclePlay], on_hold: ['warn', CirclePause], completed: ['good', CircleCheck],
};
export function StatusBadge({ status }: { status: ProjectStatus }) {
  const { t } = useI18n();
  const [tone, icon] = projectStatus[status];
  return <Badge tone={tone} icon={icon}>{t(`status.${status}`)}</Badge>;
}

const taskStatus: Record<TaskStatus, [Tone, LucideIcon]> = { todo: ['neutral', CircleDashed], in_progress: ['info', CirclePlay], done: ['good', CircleCheck] };
export function TaskBadge({ status }: { status: TaskStatus }) {
  const { t } = useI18n();
  const [tone, icon] = taskStatus[status];
  return <Badge tone={tone} icon={icon}>{t(`task.${status}`)}</Badge>;
}

const approval: Record<ApprovalStatus, [Tone, LucideIcon]> = { pending: ['warn', Clock], approved: ['good', CircleCheck], rejected: ['bad', X] };
export function ApprovalBadge({ status }: { status: ApprovalStatus }) {
  const { t } = useI18n();
  const [tone, icon] = approval[status];
  return <Badge tone={tone} icon={icon}>{t(`approval.${status}`)}</Badge>;
}

const report: Record<ReportStatus, [Tone, LucideIcon]> = { draft: ['neutral', CircleDashed], submitted: ['warn', Clock], reviewed: ['good', CircleCheck] };
export function ReportBadge({ status }: { status: ReportStatus }) {
  const { t } = useI18n();
  const [tone, icon] = report[status];
  return <Badge tone={tone} icon={icon}>{t(`report.${status}`)}</Badge>;
}

const LEVEL: Record<Priority, number> = { low: 1, medium: 2, high: 3, critical: 4 };
export const priorityRank = (p: Priority) => LEVEL[p];
export function PriorityLabel({ priority }: { priority: Priority }) {
  const { t } = useI18n();
  return (
    <span className="inline-flex items-center gap-2 text-sm whitespace-nowrap">
      <span className="flex items-end gap-0.5" aria-hidden>
        {[1, 2, 3, 4].map((i) => <span key={i} className={cx('w-1 rounded-xs', i > LEVEL[priority] ? 'bg-line-strong' : priority === 'critical' ? 'bg-bad' : 'bg-muted')} style={{ height: 4 + i * 2.5 }} />)}
      </span>
      {t(`priority.${priority}`)}
    </span>
  );
}

export function DueDate({ date, done }: { date: string | null; done?: boolean }) {
  const { t, f } = useI18n();
  if (!date) return <span className="text-muted">{t('no_date')}</span>;
  const now = new Date();
  const [y = 0, m = 1, d = 1] = date.split('-').map(Number);
  const days = Math.round((new Date(y, m - 1, d).getTime() - new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime()) / 86_400_000);
  const late = !done && days < 0;
  return (
    <span className={cx('inline-flex items-center gap-1.5 whitespace-nowrap', late && 'font-medium text-bad')} title={f.inDays(days)}>
      {late && <CircleAlert size={14} aria-hidden />}
      {f.date(date)}{late && <span className="sr-only">{t('overdue')}</span>}
    </span>
  );
}

export function Person({ id, small }: { id: string | null | undefined; small?: boolean }) {
  const { t } = useI18n();
  const p = useData().profiles.find((x) => x.id === id);
  if (!p) return <span className="text-muted">{t('nobody')}</span>;
  return <span className="inline-flex items-center gap-2 whitespace-nowrap"><Avatar name={p.full_name} size={small ? 24 : 30} />{p.full_name}</span>;
}

export function People({ list }: { list: Profile[] }) {
  return (
    <span className="inline-flex items-center -space-x-0.5">
      {list.slice(0, 4).map((p) => <Avatar key={p.id} name={p.full_name} size={28} />)}
      {list.length > 4 && <span className="pl-3 text-sm text-muted">+{list.length - 4}</span>}
      <span className="sr-only">{list.map((p) => p.full_name).join(', ')}</span>
    </span>
  );
}
