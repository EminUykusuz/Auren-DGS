import Logo from './Logo.jsx';
import { Suspense, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { NavLink, Outlet, useLocation } from 'react-router-dom';
import { LayoutDashboard, Clock, Timer as TimerIcon, ClipboardCheck, BookOpen, Users, Swords, LogOut, ShieldCheck, Settings, Sun, Moon, PanelLeftClose, PanelLeftOpen, Building2, ClipboardList, CircleHelp, NotebookPen, GraduationCap, School, FileCheck2, Megaphone, ArrowRightLeft, UserCheck, History as HistoryIcon, Palette, Wallet, Menu } from 'lucide-react';
import clsx from 'clsx';
import { useAuth, useExam } from '../store.js';
import ModeSwitch from './ModeSwitch.jsx';
import Avatar from './Avatar.jsx';
import { useTheme, bgCss } from '../theme.js';
import { get } from '../lib/api.js';
import { usePoll } from '../lib/poll.js';
import Credit from './Credit.jsx';
import { isStaff, logoUrl, useBrandColor } from '../lib/kurum.js';

// Statik ortam ışığı (animasyonsuz); renkler temadan gelir, "Işıkları kapat" ile gizlenir
const glow = (n) => `radial-gradient(closest-side, rgb(var(--glow-${n}) / var(--glow-${n}-o)), rgb(var(--glow-${n}) / 0))`;
export const Ambient = () => {
  const img = useTheme(bgCss);
  return (
  <div aria-hidden="true" className="ambient-layer pointer-events-none fixed inset-0 -z-10 overflow-hidden">
    {img && <><div className="absolute inset-0 bg-cover bg-center bg-no-repeat" style={{ backgroundImage: img }} /><div className="absolute inset-0" style={{ background: 'rgb(var(--bg) / .45)' }} /></>}
    <div className="ambient-glow absolute inset-0 bg-gradient-to-tr from-emerald-500/[0.06] via-transparent to-cyan-500/[0.06]" />
    <div className="ambient-glow absolute left-[-12%] top-[-14%] h-[720px] w-[720px]" style={{ background: glow('a') }} />
    <div className="ambient-glow absolute bottom-[-18%] right-[-10%] h-[800px] w-[800px]" style={{ background: glow('b') }} />
    <div className="ambient-glow absolute left-[30%] top-[35%] h-[560px] w-[560px]" style={{ background: glow('c') }} />
  </div>
  );
};

const nav = [
  ['/', 'Panel', LayoutDashboard], ['/calisma', 'Çalışma', Clock], ['/kronometre', 'Zamanlayıcı', TimerIcon], ['/denemeler', 'Denemeler', ClipboardCheck],
  ['/mufredat', 'Müfredat', BookOpen], ['/arkadaslar', 'Arkadaşlar', Users], ['/karsilastir', 'Karşılaştır', Swords],
];
// Kurum personeli menüsü (eski üst sekme çubuğu buraya taşındı). Yalnızca yöneticiye özel olanlar owner:true
export const KURUM_NAV = [
  ['/kurum', 'Genel', Users, { end: true }], ['/kurum/ogrenciler', 'Öğrenciler', GraduationCap], ['/kurum/siniflar', 'Sınıflar', School],
  ['/kurum/ucret', 'Kayıt ve ücret', Wallet, { owner: true }], ['/kurum/denemeler', 'Denemeler', FileCheck2], ['/kurum/odev', 'Ödev', ClipboardList], ['/kurum/duyuru', 'Duyuru', Megaphone],
  ['/kurum/yerlestirme', 'Sınıf değiştirme', ArrowRightLeft], ['/kurum/ogretmenler', 'Öğretmenler', UserCheck, { owner: true }], ['/kurum/gecmis', 'Geçmiş', HistoryIcon],
  ['/kurum/marka', 'Marka', Palette, { owner: true }], ['/kurum/yardim', 'Nasıl kullanılır', CircleHelp],
];
const titles = { '': 'Panel', calisma: 'Çalışma kaydı', kronometre: 'Zamanlayıcı', denemeler: 'Denemeler', defter: 'Yanlış defteri', mufredat: 'Müfredat ve güç analizi', arkadaslar: 'Arkadaşlar', odev: 'Haftalık ödevler', karsilastir: 'Yüz yüze karşılaştırma', ayarlar: 'Ayarlar', yardim: 'Nasıl kullanılır', admin: 'Yönetim', kurum: 'Kurum paneli' };

export const Fallback = () => (
  <div className="min-h-[60vh]" role="status" aria-label="Yükleniyor">
    <div className="h-9 w-48 animate-pulse rounded-2xl bg-white/[0.05]" />
    <div className="mt-4 grid grid-cols-2 gap-4 xl:grid-cols-4">{[0, 1, 2, 3].map(i => <div key={i} className="h-28 animate-pulse rounded-[28px] bg-white/[0.04]" />)}</div>
  </div>
);

const itemCls = (isActive, collapsed) => clsx('relative flex items-center gap-3 rounded-2xl px-3 py-2.5 text-sm transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent',
  collapsed && 'justify-center', isActive ? 'bg-white/10 text-white shadow-[inset_0_1px_0_rgba(255,255,255,.12)]' : 'text-slate-400 hover:bg-white/5 hover:text-slate-200');

// Simge-only modda hover/odak ile beliren ipucu
const Tip = ({ children, show }) => {
  const ref = useRef(null); const [pos, setPos] = useState(null);
  // Kenar çubuğu kaydırılabilir kapsayıcı (overflow) olduğu için ipucu body'ye taşınır; yoksa kesilirdi
  useEffect(() => {
    const el = ref.current?.parentElement; if (!el || !show) return;
    const on = () => { const r = el.getBoundingClientRect(); setPos({ top: r.top + r.height / 2, left: r.right + 12 }); }, off = () => setPos(null);
    el.addEventListener('mouseenter', on); el.addEventListener('mouseleave', off); el.addEventListener('focusin', on); el.addEventListener('focusout', off);
    return () => { el.removeEventListener('mouseenter', on); el.removeEventListener('mouseleave', off); el.removeEventListener('focusin', on); el.removeEventListener('focusout', off); setPos(null); };
  }, [show]);
  return show ? <><span ref={ref} hidden />{pos && createPortal(
    <span role="tooltip" style={{ position: 'fixed', top: pos.top, left: pos.left, transform: 'translateY(-50%)' }}
      className="pointer-events-none z-50 whitespace-nowrap rounded-xl border border-white/[0.08] bg-slate-900/90 px-3 py-1.5 text-xs font-medium text-white shadow-lg backdrop-blur-xl fade-in">{children}</span>, document.body)}</> : null;
};

function Item({ to, label, Icon, collapsed, badge, end }) {
  return (
    <div className="group relative">
      <NavLink to={to} end={end || to === '/' || to === '/admin'} aria-label={collapsed ? (badge > 0 ? `${label}, ${badge} bekleyen` : label) : undefined} className={({ isActive }) => itemCls(isActive, collapsed)}>
        <span className="relative"><Icon size={19} strokeWidth={1.8} className="shrink-0" aria-hidden="true" />
          {badge > 0 && <span aria-hidden="true" className="num absolute -right-2 -top-2 flex h-4 min-w-4 items-center justify-center rounded-full bg-accent px-1 text-[10px] font-bold text-onaccent">{badge}</span>}</span>
        {!collapsed && label}
      </NavLink>
      <Tip show={collapsed}>{label}</Tip>
    </div>
  );
}

// Alt menü: en çok 5 öğe sığar; fazlası "Menü" sayfasına taşınır (kurum personelinde 12+ madde var)
const mobActive = (path, to, end) => (end || to === '/' || to === '/admin') ? path === to : path === to || path.startsWith(to + '/');
function MobileNav({ items, logout, path, light, toggleMode }) {
  const [open, setOpen] = useState(false);
  useEffect(() => { setOpen(false); }, [path]);
  useEffect(() => { if (!open) return; const k = (e) => e.key === 'Escape' && setOpen(false); addEventListener('keydown', k); return () => removeEventListener('keydown', k); }, [open]);
  const many = items.length > 5, shown = many ? items.slice(0, 4) : items;
  const restActive = many && items.slice(4).some(i => mobActive(path, i.to, i.end));
  const pill = (on) => clsx('flex min-w-[44px] flex-1 items-center justify-center rounded-full p-2.5', on ? 'bg-white/15 text-white' : 'text-slate-400 active:bg-white/10');
  return (<>
    <nav aria-label="Mobil menü" className="glass-pill fixed inset-x-3 bottom-3 z-30 flex justify-between gap-1 p-1.5 md:hidden">
      {shown.map(({ to, l, I, end }) => (
        <NavLink key={to} to={to} end={end || to === '/' || to === '/admin'} aria-label={l} className={({ isActive }) => pill(isActive)}><I size={20} strokeWidth={1.8} aria-hidden="true" /></NavLink>))}
      {many ? <button type="button" onClick={() => setOpen(true)} aria-label="Tüm menü" aria-expanded={open} className={pill(restActive)}><Menu size={20} strokeWidth={1.8} aria-hidden="true" /></button>
        : <button type="button" onClick={logout} aria-label="Çıkış yap" className={pill(false)}><LogOut size={20} strokeWidth={1.8} aria-hidden="true" /></button>}
    </nav>
    {open && <div className="fixed inset-0 z-40 md:hidden" role="dialog" aria-modal="true" aria-label="Tüm menü">
      <button type="button" aria-label="Menüyü kapat" className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={() => setOpen(false)} />
      <div className="card-fixed absolute inset-x-3 bottom-3 max-h-[80dvh] overflow-y-auto rounded-[28px] border border-white/10 bg-slate-900/95 p-3 fade-in">
        <div className="grid grid-cols-3 gap-2">
          {items.map(({ to, l, I, end }) => (
            <NavLink key={to} to={to} end={end || to === '/' || to === '/admin'} className={({ isActive }) => clsx('flex flex-col items-center gap-1.5 rounded-2xl px-2 py-3 text-center text-xs', isActive ? 'bg-white/15 text-white' : 'text-slate-300 active:bg-white/10')}>
              <I size={21} strokeWidth={1.8} aria-hidden="true" /><span className="leading-tight">{l}</span></NavLink>))}
          <button type="button" onClick={toggleMode} className="flex flex-col items-center gap-1.5 rounded-2xl px-2 py-3 text-center text-xs text-slate-300 active:bg-white/10">{light ? <Moon size={21} strokeWidth={1.8} /> : <Sun size={21} strokeWidth={1.8} />}<span>{light ? 'Koyu tema' : 'Açık tema'}</span></button>
          <button type="button" onClick={logout} className="flex flex-col items-center gap-1.5 rounded-2xl px-2 py-3 text-center text-xs text-slate-300 active:bg-white/10"><LogOut size={21} strokeWidth={1.8} /><span>Çıkış</span></button>
        </div>
      </div>
    </div>}
  </>);
}

export function Shell() {
  const { user, logout } = useAuth(); const { theme, toggleMode } = useTheme(); const loc = useLocation(); const mode = useExam(s => s.mode); const part = useExam(s => s.parts[s.mode]);
  const [collapsed, setCollapsed] = useState(() => localStorage.getItem('dgs_nav') !== 'open');   // varsayılan: simge dock'u
  const toggle = () => setCollapsed(c => { localStorage.setItem('dgs_nav', c ? 'open' : 'closed'); return !c; });
  const [pending, setPending] = useState(0);
  const staff = isStaff(user);
  useBrandColor(user?.institution?.color);   // kurum rengi vurgu rengini geçersiz kılar
  const [reqs, setReqs] = useState(0);   // yanıt bekleyen teslim tarihi talepleri (kurum personeli)
  usePoll(() => { if (staff) get('/odev/requests-count').then(r => setReqs(r.open)).catch(() => {}); }, 60000);
  const [hwOpen, setHwOpen] = useState(0);   // kurum öğrencisinin teslim edilmemiş ödev sayısı
  usePoll(() => { if (!staff) get('/friends').then(r => setPending(r.incoming.length)).catch(() => {}); }, 30000);
  usePoll(() => { if (!staff && user?.institution) get('/odev/my/summary').then(r => setHwOpen(r.open)).catch(() => {}); }, 60000);
  const seg = loc.pathname.split('/')[1] ?? '';
  useEffect(() => { document.title = `${titles[seg] ?? 'Auren Study'} · Auren Study`; }, [seg, mode]);
  useEffect(() => { document.documentElement.dataset.exam = mode; }, [mode]);   // moda göre vurgu rengi (index.css)
  if (!user) return null;   // çıkış anında bu bileşen, App kaldırmadan önce bir kez daha çizilebilir
  const base = staff ? KURUM_NAV.filter(n => !n[3]?.owner || user.role === 'owner').map(([to, l, I, o]) => ({ to, l, I, end: !!o?.end, badge: to === '/kurum/odev' ? reqs : 0 })) : [...nav, ...(user.institution ? [['/odev', 'Ödevler', ClipboardList]] : []), ['/defter', 'Yanlış defteri', NotebookPen], ['/yardim', 'Nasıl kullanılır', CircleHelp]].map(([to, l, I]) => ({ to, l, I, badge: to === '/arkadaslar' ? pending : to === '/odev' ? hwOpen : 0 }));
  const items = [...base, ...(user.isAdmin ? [{ to: '/admin', l: 'Yönetim', I: ShieldCheck }] : [])];
  const inst = user.institution, logo = logoUrl(inst);
  const light = theme === 'light';

  return (
    <div className="min-h-screen">
      <Ambient />
      <aside className={clsx('card-fixed fixed left-4 top-4 z-30 hidden max-h-[calc(100dvh-2rem)] overflow-y-auto rounded-[32px] transition-[width] duration-300 md:block [scrollbar-width:none] [&::-webkit-scrollbar]:hidden', collapsed ? 'w-[72px]' : 'w-56')}>
        <div className="card !rounded-[32px] !p-3">
          <div className={clsx('flex items-center pb-3 pt-2', collapsed ? 'flex-col gap-2' : 'justify-between px-3')}>
            {collapsed ? (staff ? <NavLink to="/kurum" aria-label={inst?.name ?? 'Kurum'} className="grid h-9 w-9 place-items-center overflow-hidden rounded-xl border border-white/10 bg-white/[0.05] text-sm font-bold text-accent">{logo ? <img src={logo} alt="" className="max-h-7 max-w-7 object-contain" /> : (inst?.name ?? '?').slice(0, 1).toLocaleUpperCase('tr-TR')}</NavLink> : <NavLink to="/ayarlar" aria-label="Profil"><Avatar name={user.username} url={user.avatarUrl} size={36} /></NavLink>)
              : <div className="min-w-0">
                  {logo && <img src={logo} alt={inst.name} className="mb-2 max-h-10 max-w-full rounded-lg object-contain" />}
                  <div className="flex items-center gap-2 truncate text-lg font-bold tracking-tight text-white">{!inst && <Logo size={26} leg="rgb(var(--accent))" />}<span className="truncate">{staff || inst ? (inst?.name ?? 'Auren Study') : 'Auren Study'}</span></div><NavLink to="/ayarlar" className="mt-1 flex items-center gap-2 truncate text-xs text-slate-400 hover:text-slate-200">{!staff && <Avatar name={user.username} url={user.avatarUrl} size={20} />}<span className="truncate">{user.fullName || '@' + user.username}</span></NavLink></div>}
            <button onClick={toggle} aria-label={collapsed ? 'Menüyü genişlet' : 'Menüyü daralt'} aria-expanded={!collapsed} className="rounded-xl p-2 text-slate-400 transition hover:bg-white/5 hover:text-slate-200">
              {collapsed ? <PanelLeftOpen size={18} /> : <PanelLeftClose size={18} />}</button>
          </div>
          <nav aria-label="Ana menü" className="space-y-1">{items.map(i => <Item key={i.to} to={i.to} label={i.l} Icon={i.I} collapsed={collapsed} badge={i.badge} end={i.end} />)}</nav>
          <div className="mt-2 space-y-1 border-t border-white/[0.06] pt-2">
            <Item to="/ayarlar" label="Ayarlar" Icon={Settings} collapsed={collapsed} />
            <div className="group relative">
              <button onClick={toggleMode} aria-label={light ? 'Koyu temaya geç' : 'Açık temaya geç'} className={clsx('flex w-full items-center gap-3 rounded-2xl px-3 py-2.5 text-sm text-slate-400 transition hover:bg-white/5 hover:text-slate-200', collapsed && 'justify-center')}>
                {light ? <Moon size={19} strokeWidth={1.8} /> : <Sun size={19} strokeWidth={1.8} />}{!collapsed && (light ? 'Koyu tema' : 'Açık tema')}</button>
              <Tip show={collapsed}>{light ? 'Koyu tema' : 'Açık tema'}</Tip>
            </div>
            <div className="group relative">
              <button onClick={logout} aria-label="Çıkış" className={clsx('flex w-full items-center gap-3 rounded-2xl px-3 py-2.5 text-sm text-slate-400 transition hover:bg-white/5 hover:text-slate-200', collapsed && 'justify-center')}>
                <LogOut size={19} strokeWidth={1.8} />{!collapsed && 'Çıkış'}</button>
              <Tip show={collapsed}>Çıkış</Tip>
            </div>
          </div>
        </div>
      </aside>

      <MobileNav items={[...items, { to: '/ayarlar', l: 'Ayarlar', I: Settings }]} logout={logout} path={loc.pathname} light={light} toggleMode={toggleMode} />

      <main className={clsx('mx-auto max-w-[1680px] px-4 pb-28 pt-6 transition-[padding] duration-300 md:pb-10 md:pr-6', collapsed ? 'md:pl-[6.5rem]' : 'md:pl-[15.5rem]')}>
        {!staff && <div className="sticky top-3 z-20 -mt-1 mb-4 flex items-center justify-between gap-3">
          {staff ? <div className="glass-pill hidden items-center gap-2 px-4 py-2 text-xs text-slate-400 sm:flex"><span className="font-semibold text-slate-100">{inst?.name}</span><span aria-hidden="true">·</span><span>Kurum paneli</span></div> : <>
          <div className="glass-pill hidden items-center gap-2 px-4 py-2 text-xs text-slate-400 sm:flex"><span className="font-semibold text-slate-100">Auren Study <span className="text-accent">{mode}</span></span><span aria-hidden="true">·</span><span>{mode === 'DGS' ? 'Dikey Geçiş Sınavı' : mode === 'LGS' ? '8. sınıf · LGS' : mode === 'SAT' ? 'Digital SAT' : 'TYT · AYT'}</span></div>
          {user.examTrack === 'BOTH' ? <ModeSwitch className="ml-auto" /> : <span className="badge ml-auto bg-accent/15 text-accent">{mode} hesabı</span>}</>}
        </div>}
        <div key={seg + mode + part} className="fade-in min-h-[85dvh]"><Suspense fallback={<Fallback />}><Outlet /></Suspense></div>
        <Credit />
      </main>
    </div>
  );
}
