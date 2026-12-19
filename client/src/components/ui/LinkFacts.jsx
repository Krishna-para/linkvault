import { CalendarClock, Clock, GitFork, MapPin, Star } from 'lucide-react';
import {
  deadlineInfo, DIFFICULTY_STYLE, formatBytes, formatCount, formatDuration, KINDS, LANGUAGE_COLORS,
} from '../../lib/kinds';
import { cn } from '../../lib/utils';

const Fact = ({ icon: Icon, children, className }) => (
  <span className={cn('inline-flex shrink-0 items-center gap-1', className)}>
    {Icon && <Icon className="size-3.5" />}
    {children}
  </span>
);

/**
 * The facts that matter for each type of link, in one compact row:
 * video length and channel, problem difficulty, repo stars and language,
 * reading time, PDF size, or a job's company, place and apply-by date.
 * Renders nothing for plain web pages.
 */
export default function LinkFacts({ link, className, compact = false, showDuration = true }) {
  const m = link.meta || {};
  const facts = [];

  switch (link.kind) {
    case 'youtube':
      if (m.playlist) facts.push(<Fact key="p">Playlist</Fact>);
      if (m.channel) facts.push(<Fact key="c" className="min-w-0 shrink truncate">{m.channel}</Fact>);
      if (m.duration && showDuration) facts.push(<Fact key="d" icon={Clock}>{formatDuration(m.duration)}</Fact>);
      break;
    case 'problem':
      if (m.difficulty) {
        facts.push(
          <span key="d" className={cn('rounded-md px-1.5 py-0.5 text-[11px] font-bold', DIFFICULTY_STYLE[m.difficulty])}>{m.difficulty}</span>,
        );
      }
      if (m.platform) facts.push(<Fact key="p">{m.number ? `${m.platform} #${m.number}` : m.platform}</Fact>);
      if (!compact && m.topics?.length) facts.push(<Fact key="t" className="min-w-0 shrink truncate">{m.topics.slice(0, 3).join(', ')}</Fact>);
      break;
    case 'github':
      if (m.stars != null) facts.push(<Fact key="s" icon={Star}>{formatCount(m.stars)}</Fact>);
      if (m.language) {
        facts.push(
          <Fact key="l">
            <span className="size-2.5 rounded-full" style={{ background: LANGUAGE_COLORS[m.language] || '#7a8597' }} />
            {m.language}
          </Fact>,
        );
      }
      if (!compact && m.forks) facts.push(<Fact key="f" icon={GitFork}>{formatCount(m.forks)}</Fact>);
      if (m.archived) facts.push(<Fact key="a">Archived</Fact>);
      break;
    case 'article':
      if (m.readMinutes) facts.push(<Fact key="r" icon={Clock}>{m.readMinutes} min read</Fact>);
      if (!compact && m.author) facts.push(<Fact key="a" className="min-w-0 shrink truncate">{m.author}</Fact>);
      break;
    case 'pdf':
      facts.push(<span key="k" className="rounded-md bg-[#e5733a]/12 px-1.5 py-0.5 text-[11px] font-bold text-[#c45a22]">PDF</span>);
      if (m.sizeBytes) facts.push(<Fact key="s">{formatBytes(m.sizeBytes)}</Fact>);
      break;
    case 'job': {
      if (m.company) facts.push(<Fact key="c" className="min-w-0 shrink truncate font-semibold text-ink-soft">{m.company}</Fact>);
      if (!compact && m.location) facts.push(<Fact key="l" icon={MapPin} className="min-w-0 shrink truncate">{m.location}</Fact>);
      const deadline = deadlineInfo(m.deadline);
      if (deadline) {
        facts.push(
          <Fact key="d" icon={CalendarClock} className={cn(deadline.urgent && 'font-semibold text-danger', deadline.closed && 'line-through')}>
            {deadline.text}
          </Fact>,
        );
      }
      if (!facts.length && m.platform) facts.push(<Fact key="p">{m.platform} job</Fact>);
      break;
    }
    default:
      return null;
  }

  if (!facts.length) {
    const info = KINDS[link.kind];
    if (!info || link.kind === 'website') return null;
    facts.push(<Fact key="k" icon={info.icon}>{info.label}</Fact>);
  }

  return (
    <div className={cn('flex min-w-0 items-center gap-x-2.5 gap-y-1 text-[12px] text-ink-faint', className)}>
      {facts}
    </div>
  );
}
