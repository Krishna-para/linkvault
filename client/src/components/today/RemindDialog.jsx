import { useState } from 'react';
import { AlarmClock, BellOff, CalendarDays, Moon, Sun, Sunrise, Coffee } from 'lucide-react';
import BottomSheet from '../mobile/BottomSheet';
import Modal from '../ui/Modal';
import { formatRemind, remindOptions } from '../../lib/remind';

const ICONS = { later: Coffee, tonight: Moon, tomorrow: Sunrise, weekend: Sun, week: CalendarDays };

/** Pick when a link should come back to Today. Until then it stays out of the way. */
function Picker({ link, onPick }) {
  const [custom, setCustom] = useState('');
  const options = remindOptions();
  return (
    <div className="pb-2">
      <p className="px-5 pb-1 text-[13px] text-ink-faint">It leaves Today and comes back at the top when it's time.</p>
      <div className="mt-2 grid">
        {options.map((o) => {
          const Icon = ICONS[o.id];
          return (
            <button
              key={o.id} type="button" onClick={() => onPick(o.date)}
              className="flex items-center gap-4 px-5 py-3 text-left hover:bg-raised active:bg-raised"
            >
              <span className="grid size-9 place-items-center rounded-xl bg-cobalt-soft text-cobalt"><Icon className="size-[18px]" /></span>
              <span className="flex-1 text-[16px] font-medium">{o.label}</span>
              <span className="text-[13px] text-ink-faint">{formatRemind(o.date)}</span>
            </button>
          );
        })}
      </div>
      <form
        className="mx-5 mt-2 flex items-center gap-2 rounded-2xl bg-raised p-2 pl-3"
        onSubmit={(e) => { e.preventDefault(); if (custom) onPick(new Date(custom)); }}
      >
        <AlarmClock className="size-[18px] shrink-0 text-ink-soft" />
        <input
          type="datetime-local" value={custom} onChange={(e) => setCustom(e.target.value)} aria-label="Pick a date and time"
          min={new Date(Date.now() - new Date().getTimezoneOffset() * 60_000).toISOString().slice(0, 16)}
          className="min-w-0 flex-1 bg-transparent text-[15px] outline-none"
        />
        <button type="submit" disabled={!custom} className="btn btn-primary btn-sm">Set</button>
      </form>
      {link?.remindAt && (
        <button type="button" onClick={() => onPick(null)} className="mt-2 flex w-full items-center gap-4 px-5 py-3 text-left text-danger hover:bg-raised">
          <span className="grid size-9 place-items-center"><BellOff className="size-[18px]" /></span>
          <span className="flex-1 text-[16px] font-medium">Remove reminder</span>
          <span className="text-[13px] text-ink-faint">{formatRemind(link.remindAt)}</span>
        </button>
      )}
    </div>
  );
}

export default function RemindDialog({ link, onClose, onPick, isMobile }) {
  const pick = (date) => { onPick(link, date); onClose(); };
  if (isMobile) {
    return (
      <BottomSheet open={!!link} onClose={onClose} label="Remind me later">
        <p className="px-5 pt-1 text-[17px] font-bold">Remind me later</p>
        {link && <Picker link={link} onPick={pick} />}
      </BottomSheet>
    );
  }
  return (
    <Modal open={!!link} onClose={onClose} title="Remind me later" width="max-w-md">
      {link && <div className="-mx-6 -mt-2"><Picker link={link} onPick={pick} /></div>}
    </Modal>
  );
}
