import {useEffect, useMemo, useState} from 'react';
import {VStack, HStack, Layout, LayoutContent} from '@astryxdesign/core/Layout';
import {Text, Heading} from '@astryxdesign/core/Text';
import {Card} from '@astryxdesign/core/Card';
import {Button} from '@astryxdesign/core/Button';
import {Grid} from '@astryxdesign/core/Grid';
import {Divider} from '@astryxdesign/core/Divider';
import {Link} from '@astryxdesign/core/Link';
import {Badge} from '@astryxdesign/core/Badge';
import {Token} from '@astryxdesign/core/Token';
import {ProgressBar} from '@astryxdesign/core/ProgressBar';
import {Table, proportional} from '@astryxdesign/core/Table';
import {AreaChart, Area, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid} from 'recharts';

// Rebuilt every day by .github/workflows/profile-assets.yml in mohakpurwar/mohakpurwar.
const STATS_URL = 'https://raw.githubusercontent.com/mohakpurwar/mohakpurwar/output/stats.json';

const PROFILE = {
  name: 'Mohak Purwar',
  role: 'SDE at Bank of America',
  focus: 'DevOps, cloud and backend',
  city: 'Mumbai, India',
  tagline: 'I build, deploy & scale.',
  about:
    'I build backend systems and the cloud infrastructure that runs them, and I like owning a service end to end: API, database, deployment pipeline and health metrics.',
  links: [
    ['Portfolio', 'https://mohakpurwar.vercel.app/'],
    ['GitHub', 'https://github.com/mohakpurwar'],
    ['LinkedIn', 'https://www.linkedin.com/in/mohakpurwar'],
    ['Email', 'mailto:er.mohakpurwar@gmail.com'],
  ],
};

const EXPERIENCE = [
  {id: 'boa', org: 'Bank of America', role: 'Software Development Engineer', place: 'Mumbai', work: 'DevOps and cloud', current: true},
  {id: 'uidai', org: 'UIDAI (Aadhaar)', role: 'SDE Intern', place: 'New Delhi', work: 'Full-stack Python across backend and databases'},
];

const STACK = [
  ['Cloud & DevOps', ['AWS', 'GCP', 'Docker', 'Kubernetes', 'Helm', 'Terraform', 'Ansible', 'GitHub Actions', 'Jenkins', 'Prometheus', 'Grafana', 'Nginx', 'Linux', 'Bash']],
  ['Backend & data', ['Java', 'Python', 'Node.js', 'Express', 'PostgreSQL', 'MongoDB', 'Redis', 'C++']],
  ['Frontend', ['React', 'Next.js', 'TypeScript', 'Tailwind CSS']],
];

const PROJECTS = [
  {id: 'snip', name: 'Snip', what: 'URL shortener on Amazon EKS with CI/CD, scanning, tests and autoscaling', stack: 'Node.js · PostgreSQL · Redis · EKS', href: 'https://github.com/mohakpurwar/DevOps-Project'},
  {id: 'docker', name: 'Web server using Docker', what: 'Hardened nginx image serving the portfolio, scanned in CI and published to GHCR', stack: 'Docker · nginx · GitHub Actions', href: 'https://github.com/mohakpurwar/web-server-using-docker'},
  {id: 'hire', name: 'Hire Alpha', what: 'AI job portal', stack: 'React · Supabase · Clerk', href: 'https://hirealpha.vercel.app/'},
  {id: 'fin', name: 'Finstyra', what: 'Free financial calculators', stack: 'Next.js', href: 'https://finstyra.com'},
  {id: 'bowl', name: 'Bowlistry 2.0', what: 'Food delivery app with Razorpay checkout', stack: 'React · Express · MongoDB', href: 'https://github.com/mohakpurwar/Bowlistry_2.0'},
];

// The compounding curve from the README header, one point per year.
const YEARS = ['2022', '2023', '2024', '2025', '2026', '2027'];

const fmt = new Intl.NumberFormat('en-IN');

function useStats() {
  const [state, setState] = useState({status: 'loading', data: null});
  const load = () => {
    setState(s => ({...s, status: 'loading'}));
    fetch(`${STATS_URL}?t=${Date.now()}`)
      .then(r => (r.ok ? r.json() : Promise.reject(new Error(`HTTP ${r.status}`))))
      .then(data => setState({status: 'ready', data}))
      .catch(() => setState({status: 'error', data: null}));
  };
  useEffect(load, []);
  return [state, load];
}

// Counts up to the value once, like the README's odometer.
function CountUp({value}) {
  const [n, setN] = useState(0);
  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return setN(value);
    let raf;
    const start = performance.now();
    const tick = now => {
      const p = Math.min(1, (now - start) / 1200);
      setN(Math.round(value * (1 - Math.pow(1 - p, 3))));
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [value]);
  return fmt.format(n);
}

function Metric({label, value, unit, delay}) {
  return (
      <Card>
        <VStack gap={1}>
          <Text type="supporting" color="secondary">{label}</Text>
          <HStack gap={1} vAlign="end">
            <Heading level={2} accessibilityLevel={4}>
              {value == null ? '—' : <CountUp value={value} />}
            </Heading>
            {unit ? <Text type="body" color="secondary">{unit}</Text> : null}
          </HStack>
        </VStack>
      </Card>
  );
}

function GrowthCurve() {
  const W = 640, H = 170;
  const xs = YEARS.map((_, i) => 30 + (i * (W - 60)) / (YEARS.length - 1));
  const vals = YEARS.map((_, i) => Math.pow(1.5, i));
  const ys = vals.map(v => 140 - ((v - 1) / (vals.at(-1) - 1)) * 115);
  const d = xs.map((x, i) => `${i ? 'L' : 'M'}${x} ${ys[i]}`).join('');
  let len = 0;
  for (let i = 1; i < xs.length; i++) len += Math.hypot(xs[i] - xs[i - 1], ys[i] - ys[i - 1]);
  return (
    <svg viewBox={`0 0 ${W} ${H}`} width="100%" role="img" aria-label="Growth curve from 2022 to 2027" style={{color: 'var(--color-text-primary)'}}>
      <path d={`${d}L${xs.at(-1)} 140L${xs[0]} 140Z`} fill="currentColor" opacity=".06" />
      <path className="draw" d={d} fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" style={{'--len': Math.ceil(len)}} />
      <line x1="10" x2={W - 10} y1="140.5" y2="140.5" stroke="currentColor" opacity=".25" />
      {xs.map((x, i) => (
        <g key={YEARS[i]}>
          <circle cx={x} cy={ys[i]} r={i === xs.length - 1 ? 7 : 5} fill="currentColor" stroke="var(--color-background-body)" strokeWidth="3" className="rise" style={{animationDelay: `${300 + i * 380}ms`}} />
          <text x={x} y="162" textAnchor="middle" fontSize="12" fill="currentColor" opacity={i === xs.length - 1 ? 1 : 0.55} fontWeight={i === xs.length - 1 ? 600 : 400}>
            {YEARS[i]}
          </text>
        </g>
      ))}
      <text x={xs[3] + 20} y={ys[4] - 14} fontSize="13" fill="currentColor" opacity=".55" className="mono">A = P(1 + r)ⁿ</text>
    </svg>
  );
}

function Activity({stats}) {
  const data = useMemo(() => {
    const days = stats?.last30 ?? [];
    const end = new Date();
    return days.map((n, i) => {
      const d = new Date(end);
      d.setDate(end.getDate() - (days.length - 1 - i));
      return {day: d.toLocaleDateString('en-GB', {day: 'numeric', month: 'short'}), n};
    });
  }, [stats]);
  const delta = stats?.prev30Total ? Math.round(((stats.last30Total - stats.prev30Total) / stats.prev30Total) * 100) : null;
  return (
    <Card>
      <VStack gap={4}>
        <HStack hAlign="between" vAlign="center">
          <Heading level={4} accessibilityLevel={3}>Last 30 days</Heading>
          <HStack gap={2} vAlign="center">
            <Text type="body">{stats ? `${fmt.format(stats.last30Total)} contributions` : '—'}</Text>
            {delta != null ? <Badge label={`${delta >= 0 ? '▲' : '▼'} ${Math.abs(delta)}%`} /> : null}
          </HStack>
        </HStack>
        <ResponsiveContainer width="100%" height={180}>
          <AreaChart data={data} margin={{top: 6, right: 6, bottom: 0, left: -18}}>
            <defs>
              <linearGradient id="fill" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0" stopColor="currentColor" stopOpacity=".22" />
                <stop offset="1" stopColor="currentColor" stopOpacity="0" />
              </linearGradient>
            </defs>
            <CartesianGrid vertical={false} stroke="currentColor" strokeOpacity=".08" />
            <XAxis dataKey="day" tick={{fontSize: 11, fill: 'currentColor', opacity: 0.55}} tickLine={false} axisLine={false} interval={6} />
            <YAxis allowDecimals={false} tick={{fontSize: 11, fill: 'currentColor', opacity: 0.55}} tickLine={false} axisLine={false} />
            <Tooltip contentStyle={{background: 'var(--color-background-body)', border: '1px solid var(--color-border)', borderRadius: 8}} />
            <Area type="monotone" dataKey="n" name="Contributions" stroke="currentColor" strokeWidth={2} fill="url(#fill)" animationDuration={1600} />
          </AreaChart>
        </ResponsiveContainer>
      </VStack>
    </Card>
  );
}

function Languages({stats}) {
  const langs = stats?.languages ?? [];
  return (
    <Card>
      <VStack gap={4}>
        <Heading level={4} accessibilityLevel={3}>Languages by code size</Heading>
        {langs.length === 0 ? <Text color="secondary">No public code measured yet.</Text> : null}
        {langs.map((l, i) => (
          <VStack key={l.name} gap={1} >
            <HStack hAlign="between">
              <Text type="supporting">{l.name}</Text>
              <Text type="supporting" color="secondary">{(l.share * 100).toFixed(1)}%</Text>
            </HStack>
            <ProgressBar value={l.share * 100} label={l.name} isLabelHidden />
          </VStack>
        ))}
      </VStack>
    </Card>
  );
}


const projectColumns = [
  {key: 'name', header: 'Project', width: proportional(1.2), renderCell: p => <Link href={p.href}>{p.name}</Link>},
  {key: 'what', header: 'What it is', width: proportional(3)},
  {key: 'stack', header: 'Built with', width: proportional(1.8), renderCell: p => <Text type="supporting" color="secondary">{p.stack}</Text>},
];

export default function App({mode, onToggleMode}) {
  const [{status, data: stats}, reload] = useStats();
  const updated = stats?.asOf;

  return (
    <Layout
      height="fill"
      content={
        <LayoutContent role="main" padding={6}>
          <VStack gap={6}>
            {/* Hero */}
            <Card>
              <Grid columns={{minWidth: 320, max: 2, repeat: 'fit'}} gap={6}>
                <VStack gap={3}>
                  <HStack gap={2} vAlign="center">
                    <Badge label="Live" />
                    <Text type="supporting" color="secondary">{PROFILE.role} · {PROFILE.city}</Text>
                  </HStack>
                  <Heading level={1}>{PROFILE.name}</Heading>
                  <Heading level={3} accessibilityLevel={2}>{PROFILE.tagline}</Heading>
                  <Text color="secondary">{PROFILE.about}</Text>
                  <HStack gap={3} wrap="wrap">
                    {PROFILE.links.map(([label, href]) => (
                      <Link key={label} href={href}>{label}</Link>
                    ))}
                  </HStack>
                </VStack>
                <GrowthCurve />
              </Grid>
            </Card>

            {/* Live numbers */}
            <HStack hAlign="between" vAlign="center" wrap="wrap">
              <VStack gap={0}>
                <Heading level={3} accessibilityLevel={2}>GitHub, live</Heading>
                <Text type="supporting" color="secondary">
                  {status === 'error' ? 'Could not load stats. Try reloading.' : updated ? `Updated ${updated}` : 'Loading…'}
                </Text>
              </VStack>
              <HStack gap={2}>
                <Button label="Reload" variant="secondary" size="md" onClick={reload} />
                <Button label={mode === 'dark' ? 'Light mode' : 'Dark mode'} variant="secondary" size="md" onClick={onToggleMode} />
              </HStack>
            </HStack>
            <Grid columns={{minWidth: 180, max: 4, repeat: 'fit'}} gap={4}>
              <Metric label={`Contributions in ${stats?.year ?? new Date().getFullYear()}`} value={stats?.contributionsYear} delay={0} />
              <Metric label="Contributions, all time" value={stats?.contributionsAll} delay={80} />
              <Metric label="Commits, all time" value={stats?.commitsAll} delay={160} />
              <Metric label="Pull requests" value={stats?.pullRequests} delay={240} />
              <Metric label="Stars earned" value={stats?.stars} delay={320} />
              <Metric label="Public repos" value={stats?.publicRepos} delay={400} />
              <Metric label="Current streak" value={stats?.currentStreak} unit="days" delay={480} />
              <Metric label="Longest streak" value={stats?.longestStreak} unit="days" delay={560} />
            </Grid>
            <Grid columns={{minWidth: 340, max: 2, repeat: 'fit'}} gap={4}>
              <Activity stats={stats} />
              <Languages stats={stats} />
            </Grid>

            <Divider />

            {/* Experience + stack */}
            <Grid columns={{minWidth: 340, max: 2, repeat: 'fit'}} gap={4}>
              <Card>
                <VStack gap={4}>
                  <Heading level={4} accessibilityLevel={3}>Experience</Heading>
                  {EXPERIENCE.map(e => (
                    <VStack key={e.id} gap={1}>
                      <HStack gap={2} vAlign="center">
                        <Text type="body" weight="bold">{e.org}</Text>
                        {e.current ? <Badge label="Now" /> : null}
                      </HStack>
                      <Text type="supporting">{e.role} · {e.place}</Text>
                      <Text type="supporting" color="secondary">{e.work}</Text>
                    </VStack>
                  ))}
                </VStack>
              </Card>
              <Card>
                <VStack gap={4}>
                  <Heading level={4} accessibilityLevel={3}>Stack</Heading>
                  {STACK.map(([group, items]) => (
                    <VStack key={group} gap={2}>
                      <Text type="supporting" color="secondary">{group}</Text>
                      <HStack gap={2} wrap="wrap">
                        {items.map(t => <Token key={t} label={t} />)}
                      </HStack>
                    </VStack>
                  ))}
                </VStack>
              </Card>
            </Grid>

            {/* Projects */}
            <Card>
              <VStack gap={4}>
                <HStack hAlign="between" vAlign="center">
                  <Heading level={4} accessibilityLevel={3}>Projects</Heading>
                  <Link href="https://github.com/mohakpurwar?tab=repositories">All repositories</Link>
                </HStack>
                <Table data={PROJECTS} columns={projectColumns} idKey="id" density="compact" dividers="rows" hasHover />
              </VStack>
            </Card>

            <Text type="supporting" color="secondary">
              Built with Astryx · numbers from the GitHub API, refreshed daily
            </Text>
          </VStack>
        </LayoutContent>
      }
    />
  );
}
