// The sample server behind the hero's desktop, and the shell its Terminal
// runs. All of it is made up and kept in memory: a reload starts over.
export type Dir = { [name: string]: Dir | string }

export const HOME = '/home/dangth'

export const state = {
  host: 'dangth-vps',
  cpu: 35,
  mem: 34,
  fs: {
    home: {
      dangth: {
        projects: {
          api: {
            'compose.yml': 'services:\n  api:\n    image: myapp/api:2.4.1\n    ports: ["8080:8080"]\n  db:\n    image: postgres:16\n  redis:\n    image: redis:7-alpine\n',
            'main.go': 'package main\n\nimport "net/http"\n\nfunc main() {\n\thttp.HandleFunc("/health", health)\n\thttp.ListenAndServe(":8080", nil)\n}\n',
            'README.md': '# api\n\nThe shop API. Run it with `docker compose up -d`.\n',
          },
          docs: { 'index.md': '# Docs\n\nStart here.\n' },
        },
        '.bashrc': "export EDITOR=vim\nalias ll='ls -la'\n",
        'deploy.sh': '#!/bin/sh\nset -e\ngit pull\ndocker compose up -d --build\ncurl -fsS localhost:8080/health\n',
        'notes.txt': 'Try me: change this text, save it,\nthen run `cat notes.txt` in the Terminal.\n',
      },
    },
    etc: { hostname: 'dangth-vps\n', nginx: { 'nginx.conf': 'worker_processes auto;\nevents { worker_connections 1024; }\n' } },
    var: { log: { syslog: 'systemd[1]: Started nginx.service.\n' } },
  } as Dir,
  containers: [
    { name: 'api', image: 'myapp/api:2.4.1', port: '8080', cpu: '2.4%', ram: '182 MB', on: true },
    { name: 'db', image: 'postgres:16', port: '5432', cpu: '0.8%', ram: '96 MB', on: true },
    { name: 'redis', image: 'redis:7-alpine', port: '6379', cpu: '0.3%', ram: '8 MB', on: true },
    { name: 'gateway', image: 'myapp/gateway:1.9', port: '3000', cpu: '0.1%', ram: '12 MB', on: true },
    { name: 'migrate', image: 'myapp/api:2.4.1', port: '', cpu: '0.2%', ram: '40 MB', on: false },
  ],
  services: [
    { name: 'nginx', note: 'A high performance web server', on: true },
    { name: 'docker', note: 'Docker Application Container Engine', on: true },
    { name: 'ssh', note: 'OpenBSD Secure Shell server', on: true },
    { name: 'cron', note: 'Regular background program processing', on: true },
    { name: 'postfix', note: 'Mail Transport Agent', on: false },
  ],
  commits: [
    { id: '0001eef', msg: 'fix(cart): keep the coupon after login', who: 'Lê Hoa', tag: 'develop', files: ['cart/session.go +12 -3', 'cart/session_test.go +28 -0'] },
    { id: '9c41b7a', msg: 'feat(checkout): pay by bank transfer', who: 'dangth', tag: '', files: ['checkout/bank.go +96 -0', 'checkout/routes.go +4 -1'] },
    { id: '5d20f18', msg: "Merge branch 'feature/invoice'", who: 'dangth', tag: 'main', files: ['orders/invoice.go +61 -44'] },
    { id: 'e87a3c2', msg: 'docs: explain the deploy steps', who: 'Lê Hoa', tag: '', files: ['README.md +18 -2'] },
    { id: '27bb950', msg: 'refactor(orders): split the invoice builder', who: 'dangth', tag: '', files: ['orders/builder.go +74 -70'] },
  ],
}

export const isDir = (n: unknown): n is Dir => typeof n === 'object' && n !== null

/** An absolute path from what was typed: ~, . and .. included. */
export function resolve(cwd: string, p: string): string {
  const full = p === '~' || p.startsWith('~/') ? HOME + p.slice(1) : p.startsWith('/') ? p : `${cwd}/${p}`
  const out: string[] = []
  for (const part of full.split('/')) {
    if (part === '..') out.pop()
    else if (part && part !== '.') out.push(part)
  }
  return `/${out.join('/')}`
}

export function node(path: string): Dir | string | undefined {
  let n: Dir | string | undefined = state.fs
  for (const part of path.split('/').filter(Boolean)) {
    if (!isDir(n) || !Object.hasOwn(n, part)) return undefined
    n = n[part]
  }
  return n
}

export const parent = (path: string) => path.replace(/\/[^/]*$/, '') || '/'
export const base = (path: string) => path.slice(path.lastIndexOf('/') + 1)
export const tilde = (path: string) =>
  path === HOME || path.startsWith(`${HOME}/`) ? `~${path.slice(HOME.length)}` : path

/** Folders first, then by name. */
export const entries = (d: Dir) =>
  Object.entries(d).sort(([a, x], [b, y]) => Number(isDir(y)) - Number(isDir(x)) || a.localeCompare(b))

export const COMMANDS = [
  'cat', 'cd', 'clear', 'date', 'df', 'docker', 'echo', 'exit', 'free', 'git', 'help', 'history', 'hostname', 'ls',
  'mkdir', 'open', 'pwd', 'rm', 'sudo', 'systemctl', 'touch', 'uname', 'uptime', 'whoami',
]

export interface Session {
  cwd: string
  history: string[]
}

export interface Result {
  out?: string
  clear?: boolean
  exit?: boolean
  open?: string
  /** The sample server changed: other windows should draw again. */
  changed?: boolean
}

export function run(line: string, s: Session, appIds: string[]): Result {
  let args = line.trim().split(/\s+/).map((a) => a.replace(/^(['"])(.*)\1$/, '$2'))
  if (args[0] === 'sudo') args = args.slice(1)
  const [cmd = '', ...rest] = args
  const [sub = '', target = ''] = rest
  const words = rest.filter((a) => !a.startsWith('-'))
  switch (cmd) {
    case '':
      return {}
    case 'help':
      return { out: `A sample shell. Try:\n  ls   cd projects/api   cat compose.yml\n  docker ps   docker stop redis\n  systemctl status nginx   git log\n  open monitor   uptime   clear` }
    case 'pwd':
      return { out: s.cwd }
    case 'cd': {
      const to = resolve(s.cwd, words[0] ?? '~')
      const n = node(to)
      if (n === undefined) return { out: `cd: ${words[0]}: No such file or directory` }
      if (!isDir(n)) return { out: `cd: ${words[0]}: Not a directory` }
      s.cwd = to
      return {}
    }
    case 'll':
    case 'ls': {
      const n = node(resolve(s.cwd, words[0] ?? '.'))
      if (n === undefined) return { out: `ls: cannot access '${words[0]}': No such file or directory` }
      if (!isDir(n)) return { out: words[0] }
      const flags = rest.filter((a) => a.startsWith('-')).join('') + (cmd === 'll' ? 'la' : '')
      const list = entries(n).filter(([k]) => flags.includes('a') || !k.startsWith('.'))
      if (!flags.includes('l')) return { out: list.map(([k, v]) => (isDir(v) ? `${k}/` : k)).join('  ') }
      return {
        out: list
          .map(([k, v]) => `${isDir(v) ? 'drwxr-xr-x' : '-rw-r--r--'} dangth ${String(isDir(v) ? 4096 : v.length).padStart(5)} ${k}`)
          .join('\n'),
      }
    }
    case 'cat': {
      if (!words[0]) return { out: 'cat: which file?' }
      const n = node(resolve(s.cwd, words[0]))
      if (n === undefined) return { out: `cat: ${words[0]}: No such file or directory` }
      return { out: isDir(n) ? `cat: ${words[0]}: Is a directory` : n.replace(/\n$/, '') }
    }
    case 'mkdir':
    case 'touch': {
      if (!words[0]) return { out: `${cmd}: missing operand` }
      const path = resolve(s.cwd, words[0])
      const dir = node(parent(path))
      if (!isDir(dir)) return { out: `${cmd}: cannot create '${words[0]}': No such file or directory` }
      if (node(path) !== undefined) return cmd === 'touch' ? {} : { out: `mkdir: cannot create directory '${words[0]}': File exists` }
      dir[base(path)] = cmd === 'mkdir' ? {} : ''
      return { changed: true }
    }
    case 'rm': {
      if (!words[0]) return { out: 'rm: missing operand' }
      const path = resolve(s.cwd, words[0])
      const n = node(path)
      if (n === undefined) return { out: `rm: cannot remove '${words[0]}': No such file or directory` }
      if (isDir(n) && !rest.some((a) => /^-\w*r/.test(a))) return { out: `rm: cannot remove '${words[0]}': Is a directory` }
      if (path === '/' || s.cwd === path || s.cwd.startsWith(`${path}/`)) return { out: `rm: refusing to remove '${words[0]}'` }
      delete (node(parent(path)) as Dir)[base(path)]
      return { changed: true }
    }
    case 'echo':
      return { out: rest.join(' ').replace(/^(['"])(.*)\1$/, '$2') }
    case 'whoami':
      return { out: 'dangth' }
    case 'hostname':
      return { out: state.host }
    case 'uname':
      return { out: sub === '-a' ? `Linux ${state.host} 6.8.0-48-generic x86_64 GNU/Linux` : 'Linux' }
    case 'date':
      return { out: new Date().toString().replace(/ \(.*/, '') }
    case 'uptime':
      return { out: 'up 42 days, 3:17,  1 user,  load average: 0.42, 0.38, 0.31' }
    case 'free':
      return { out: '        total   used   free\nMem:    16Gi   5.5Gi   10Gi' }
    case 'df':
      return { out: 'Filesystem  Size  Used  Avail  Use%\n/dev/vda1    80G   50G    30G   62%' }
    case 'history':
      return { out: s.history.map((h, i) => `${String(i + 1).padStart(4)}  ${h}`).join('\n') }
    case 'docker': {
      if (sub === 'ps') {
        const list = state.containers.filter((c) => c.on || rest.includes('-a'))
        return { out: ['NAME      STATUS   IMAGE', ...list.map((c) => `${c.name.padEnd(10)}${(c.on ? 'Up' : 'Exited').padEnd(9)}${c.image}`)].join('\n') }
      }
      if (!['start', 'stop', 'restart'].includes(sub)) return { out: 'Usage: docker ps [-a] | start | stop | restart NAME' }
      const c = state.containers.find((x) => x.name === target)
      if (!c) return { out: `Error: No such container: ${target}` }
      c.on = sub !== 'stop'
      return { out: target, changed: true }
    }
    case 'systemctl': {
      if (!['status', 'start', 'stop', 'restart'].includes(sub)) return { out: 'Usage: systemctl status | start | stop | restart NAME' }
      const name = target.replace(/\.service$/, '')
      const v = state.services.find((x) => x.name === name)
      if (!v) return { out: `Unit ${name || '?'}.service could not be found.` }
      if (sub === 'status') return { out: `${v.on ? '●' : '○'} ${v.name}.service - ${v.note}\n   Active: ${v.on ? 'active (running)' : 'inactive (dead)'}` }
      v.on = sub !== 'stop'
      return { changed: true }
    }
    case 'git':
      if (sub === 'log') return { out: state.commits.map((c) => `${c.id} ${c.msg}`).join('\n') }
      if (sub === 'status') return { out: 'On branch develop\nnothing to commit, working tree clean' }
      return { out: 'Usage: git log | status' }
    case 'open':
      return appIds.includes(sub) ? { open: sub } : { out: `open: one of ${appIds.join(', ')}` }
    case 'clear':
      return { clear: true }
    case 'exit':
      return { exit: true }
    default:
      return { out: `${cmd}: command not found. Type help.` }
  }
}

/** The line with its last word completed, or null when nothing fits. */
export function complete(line: string, s: Session): string | null {
  const word = line.slice(line.lastIndexOf(' ') + 1)
  const head = line.slice(0, line.length - word.length)
  let names: string[]
  let prefix = ''
  if (!head.trim()) names = COMMANDS.map((c) => `${c} `)
  else {
    prefix = word.slice(0, word.lastIndexOf('/') + 1)
    const d = node(resolve(s.cwd, prefix || '.'))
    names = isDir(d) ? entries(d).map(([k, v]) => (isDir(v) ? `${k}/` : k)) : []
  }
  const stem = word.slice(prefix.length)
  const hits = names.filter((n) => n.startsWith(stem))
  const [first] = hits
  if (first === undefined) return null
  let common = first
  for (const h of hits) while (!h.startsWith(common)) common = common.slice(0, -1)
  return common.length > stem.length ? head + prefix + common : null
}
