import { useRef } from 'react';
import {
  Archive, ChevronRight, Download, FileDown, Inbox, Stethoscope, TriangleAlert, Upload, AlarmClock,
} from 'lucide-react';
import { usePwaInstall } from '../../lib/pwa';
import { cn } from '../../lib/utils';

export function Group({ title, children }) {
  return (
    <section className="mt-6">
      {title && <h2 className="mb-2 px-1 text-[13px] font-semibold text-ink-faint">{title}</h2>}
      <div className="overflow-hidden rounded-[22px] bg-surface shadow-card ring-1 ring-line/70 [&>*+*]:border-t [&>*+*]:border-line">{children}</div>
    </section>
  );
}

export function Row({ icon: Icon, color = '#5b4bef', children, hint, onClick, danger, badge }) {
  return (
    <button type="button" onClick={onClick} className="flex w-full items-center gap-3.5 px-4 py-3.5 text-left active:bg-raised">
      <span className="grid size-9 shrink-0 place-items-center rounded-xl" style={{ background: `color-mix(in srgb, ${color} 15%, transparent)`, color }}>
        <Icon className="size-[18px]" />
      </span>
      <span className={cn('flex-1 text-[16px] font-medium', danger && 'text-danger')}>{children}</span>
      {badge > 0 && <span className="rounded-full bg-danger px-2 py-0.5 text-[12px] font-bold text-white">{badge}</span>}
      {hint != null && <span className="text-[14px] text-ink-faint tabular-nums">{hint}</span>}
      {!danger && <ChevronRight className="size-5 text-ink-faint" />}
    </button>
  );
}

/** Phone only: Inbox, Reminders, broken links, Archive, import/export and installing the app. */
export function ToolsGroups({ stats, onView, onImport, onExport, onCheckLinks }) {
  const { canInstall, install } = usePwaInstall();
  const fileRef = useRef(null);
  return (
    <>
      <Group title="Your lists">
        <Row icon={Inbox} color="#5b4bef" hint={stats.inbox || 0} onClick={() => onView('inbox')}>Inbox</Row>
        <Row icon={AlarmClock} color="#f59e0b" hint={stats.reminders || 0} onClick={() => onView('reminders')}>Reminders</Row>
        <Row icon={TriangleAlert} color="#f43f5e" badge={stats.broken} hint={stats.broken ? null : 0} onClick={() => onView('broken')}>Links that stopped loading</Row>
        <Row icon={Archive} color="#14b8a6" hint={stats.archived || 0} onClick={() => onView('archived')}>Archive</Row>
      </Group>
      <Group title="Import and export">
        <Row icon={Upload} color="#3b82f6" onClick={() => fileRef.current?.click()}>Import browser bookmarks</Row>
        <Row icon={FileDown} color="#64748b" hint="JSON" onClick={() => onExport('json')}>Export a backup</Row>
        <Row icon={FileDown} color="#64748b" hint="CSV" onClick={() => onExport('csv')}>Export for spreadsheets</Row>
        <Row icon={FileDown} color="#64748b" hint="HTML" onClick={() => onExport('html')}>Export as bookmarks file</Row>
        <Row icon={Stethoscope} color="#16a34a" onClick={onCheckLinks}>Check all links now</Row>
        {canInstall && <Row icon={Download} color="#7c3aed" onClick={install}>Install the app</Row>}
      </Group>
      <input
        ref={fileRef} type="file" accept=".html,.htm" className="hidden"
        onChange={(e) => { const f = e.target.files?.[0]; if (f) onImport(f); e.target.value = ''; }}
      />
    </>
  );
}
