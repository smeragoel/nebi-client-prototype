import { Eye, EyeOff } from 'lucide-react'
import { useEffect, useState } from 'react'
import { FormField } from '@/components/form/fields'
import { Button } from '@/components/ui/button'
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Spinner } from '@/components/ui/spinner'
import { Tabs, TabsList, TabsPanel, TabsTab } from '@/components/ui/tabs'
import { DEFAULT_CONNECTION, NO_SIGN_IN_CONNECTION } from '@/data/server'
import { useStore } from '@/state/store'

/**
 * Where the connect dialog is. `url`: typing the address. `signin`: the sign-in dialog on its Browser tab
 * (waiting for the browser). `token`: the same dialog on its API token tab. `token-refused`: the server
 * didn't accept the pasted token.
 */
export type ConnectStep = 'url' | 'signin' | 'refused' | 'expired' | 'token' | 'token-refused'

const PROBE_MS = 900
/** How long the identity provider's code lasts in the prototype. */
const CODE_SECONDS = 10 * 60
const CODES = ['WDJB-MJHT', 'QKRT-4LXP', 'HNVC-7ZMA']

/**
 * Figma `02b - Connect server (dialog)` 2099:4743 and `02e Connect and sign in` 3399:26572.
 * No Authentication toggle: the server says whether it needs a sign-in (nebi#739 change 6). A server
 * with sign-in off connects at once; any other opens the browser sign-in, which shows a code to confirm
 * there (the device sign-in from nebi#599). The sign-in dialog has two tabs, Browser and API token; the
 * token tab matches `nebi login --token` (Q5, changed in the 14 Dec review: the UI matches the CLI). Tabs
 * replaced a "Sign in with an API token instead" link after Philip found the swapping dialog unexpected.
 *
 * The prototype has no browser to wait for, so **Open sign-in page** stands in for confirming the code.
 * Hosts for the other answers: `localhost…` has no sign-in, a host with `down` can't be reached, a host
 * with `notnebi` isn't a Nebi server. A token with `bad` or `expired` in it, or shorter than 12
 * characters, isn't accepted.
 */
export function ConnectDialog({
  open,
  onOpenChange,
  initialStep = 'url',
  reconnect = false,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  initialStep?: ConnectStep
  /** Sign in again to the stored address after the sign-in expired: no address field. */
  reconnect?: boolean
}) {
  const { connection, connect } = useStore()
  const [step, setStep] = useState<ConnectStep>(initialStep)
  const [url, setUrl] = useState(reconnect && connection ? connection.url : '')
  const [host, setHost] = useState(reconnect && connection ? connection.url : DEFAULT_CONNECTION.url)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [attempt, setAttempt] = useState(0)

  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    const clean = url.trim().replace(/^https?:\/\//, '').replace(/\/$/, '')
    if (!clean) return setError('Enter a server address.')
    if (!/^[a-z0-9.-]+(:\d+)?(\/.*)?$/i.test(clean)) return setError('That doesn’t look like a server address. Try nebi.example.com.')
    const name = clean.split('/')[0]
    setBusy(true)
    window.setTimeout(() => {
      setBusy(false)
      if (/down/i.test(name)) return setError(`Couldn’t reach ${name}. Check the address and your network, then try again.`)
      if (/notnebi/i.test(name)) return setError(`${name} answered, but it isn’t a Nebi server this app can use.`)
      if (/^localhost/i.test(name)) {
        connect({ ...NO_SIGN_IN_CONNECTION, url: clean })
        onOpenChange(false)
        return
      }
      setHost(clean)
      setAttempt((n) => n + 1)
      setStep('signin')
    }, PROBE_MS)
  }

  const signedIn = () => {
    connect({ url: host, auth: 'oidc', signedInAs: DEFAULT_CONNECTION.signedInAs })
    onOpenChange(false)
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-[520px]">
        {step === 'url' && (
          <form onSubmit={submit} className="grid gap-4" noValidate>
            <DialogHeader>
              <DialogTitle>Connect server</DialogTitle>
              <DialogDescription>You can connect to one server at a time. If it needs a sign-in, your browser opens next.</DialogDescription>
            </DialogHeader>
            <FormField label="Server URL" error={error}>
              <Input
                value={url}
                onChange={(e) => {
                  setUrl(e.target.value)
                  setError(null)
                }}
                placeholder="nebi.example.com"
                autoFocus
                spellCheck={false}
              />
            </FormField>
            <DialogFooter>
              <DialogClose render={<Button variant="secondary" />}>Cancel</DialogClose>
              <Button render={<button type="submit" />} loading={busy} loadingText="Connecting…">
                Connect
              </Button>
            </DialogFooter>
          </form>
        )}

        {(step === 'signin' || step === 'token' || step === 'token-refused') && (
          <SignIn
            key={attempt}
            host={host}
            code={CODES[attempt % CODES.length]}
            initialMethod={step === 'signin' ? 'browser' : 'token'}
            initialRefused={step === 'token-refused'}
            onOpenPage={() => window.setTimeout(signedIn, 1200)}
            onSignedIn={signedIn}
            onExpired={() => setStep('expired')}
          />
        )}

        {(step === 'refused' || step === 'expired') && (
          <div className="grid gap-4">
            <DialogHeader>
              <DialogTitle>{step === 'refused' ? 'Sign-in refused' : 'Sign-in code expired'}</DialogTitle>
              <DialogDescription>
                {step === 'refused'
                  ? 'The sign-in was refused in the browser. Nothing was saved.'
                  : 'The code wasn’t confirmed in time. Nothing was saved.'}
              </DialogDescription>
            </DialogHeader>
            <DialogFooter>
              <DialogClose render={<Button variant="secondary" />}>Cancel</DialogClose>
              <Button
                onClick={() => {
                  setAttempt((n) => n + 1)
                  setStep('signin')
                }}
              >
                Get a new code
              </Button>
            </DialogFooter>
          </div>
        )}
      </DialogContent>
    </Dialog>
  )
}

const TOKEN_REFUSED = 'This token isn’t valid or has expired. Paste a new one.'
const SAMPLE_BAD_TOKEN = 'eyJhbGciOiJSUzI1NiJ9.expired.token'

type Method = 'browser' | 'token'

/**
 * Figma `02e - Sign in: waiting for the browser` 3497:29662, `… with an API token` 3497:29776 and
 * `… not accepted` 3497:29884. One dialog with two tabs. Each tab follows the standard code / token
 * sign-in layout: one instruction sentence in body text, the code or field, then a muted status or hint.
 * The code and its countdown keep running on the token tab, so going back to Browser doesn't start over.
 * The footer's main button follows the tab.
 */
function SignIn({
  host,
  code,
  initialMethod,
  initialRefused,
  onOpenPage,
  onSignedIn,
  onExpired,
}: {
  host: string
  code: string
  initialMethod: Method
  initialRefused: boolean
  onOpenPage: () => void
  onSignedIn: () => void
  onExpired: () => void
}) {
  const [method, setMethod] = useState<Method>(initialMethod)
  const [left, setLeft] = useState(CODE_SECONDS)
  const [opening, setOpening] = useState(false)
  const [token, setToken] = useState(initialRefused ? SAMPLE_BAD_TOKEN : '')
  const [shown, setShown] = useState(false)
  const [error, setError] = useState<string | null>(initialRefused ? TOKEN_REFUSED : null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    const t = window.setInterval(() => setLeft((s) => s - 1), 1000)
    return () => window.clearInterval(t)
  }, [])
  // An expired code only interrupts on the Browser tab; on the token tab it shows when you switch back.
  useEffect(() => {
    if (left <= 0 && method === 'browser') onExpired()
  }, [left, method, onExpired])

  const mmss = `${Math.floor(Math.max(left, 0) / 60)}:${String(Math.max(left, 0) % 60).padStart(2, '0')}`

  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    if (method !== 'token') return
    const t = token.trim()
    if (!t) return
    setBusy(true)
    window.setTimeout(() => {
      setBusy(false)
      if (t.length < 12 || /bad|expired/i.test(t)) return setError(TOKEN_REFUSED)
      onSignedIn()
    }, PROBE_MS)
  }

  return (
    <form onSubmit={submit} className="grid gap-4" noValidate>
      <DialogHeader>
        <DialogTitle>Sign in to {host}</DialogTitle>
      </DialogHeader>
      <Tabs
        value={method}
        onValueChange={(m) => {
          setMethod(m as Method)
          setError(null)
        }}
        className="gap-4"
      >
        <TabsList className="w-full bg-muted">
          <TabsTab value="browser" className="flex-1">
            Browser
          </TabsTab>
          <TabsTab value="token" className="flex-1">
            API token
          </TabsTab>
        </TabsList>

        <TabsPanel value="browser" className="grid gap-4">
          <p className="text-foreground text-sm">Enter this code on the sign-in page in your browser.</p>
          <div className="flex items-center justify-center rounded-md bg-muted px-4 py-3">
            <span className="font-semibold text-2xl text-foreground tracking-[0.15em]" aria-label={`Code ${code.split('').join(' ')}`}>
              {code}
            </span>
          </div>
          <p className="flex items-center gap-2 text-muted-foreground text-xs" aria-live="off">
            <Spinner className="size-3.5" aria-hidden />
            Waiting for confirmation. The code expires in {mmss}.
          </p>
        </TabsPanel>

        <TabsPanel value="token" className="grid gap-4">
          <p className="text-foreground text-sm">Paste an API token from your organization’s sign-in provider.</p>
          <FormField label="API token" description="Tokens expire quickly." error={error}>
            <div className="relative">
              <Input
                type={shown ? 'text' : 'password'}
                value={token}
                onChange={(e) => {
                  setToken(e.target.value)
                  setError(null)
                }}
                placeholder="Paste your token"
                aria-label="API token"
                autoFocus={initialMethod === 'token'}
                autoComplete="off"
                spellCheck={false}
                aria-invalid={!!error}
                className="pr-10"
              />
              {/* While refused, the NDS Input shows its own warning icon in this spot (as in Figma 3497:29884). */}
              {!error && (
                <Button
                  variant="ghost"
                  size="icon-sm"
                  className="absolute top-1/2 right-1 -translate-y-1/2"
                  aria-label={shown ? 'Hide token' : 'Show token'}
                  aria-pressed={shown}
                  onClick={() => setShown((v) => !v)}
                >
                  {shown ? <EyeOff aria-hidden /> : <Eye aria-hidden />}
                </Button>
              )}
            </div>
          </FormField>
        </TabsPanel>
      </Tabs>

      <DialogFooter>
        <DialogClose render={<Button variant="secondary" />}>Cancel</DialogClose>
        {method === 'browser' ? (
          <Button
            variant="secondary"
            loading={opening}
            loadingText="Confirming…"
            onClick={() => {
              setOpening(true)
              onOpenPage()
            }}
          >
            Open sign-in page
          </Button>
        ) : (
          <Button render={<button type="submit" />} disabled={!token.trim()} loading={busy} loadingText="Signing in…">
            Sign in
          </Button>
        )}
      </DialogFooter>
    </form>
  )
}

/** Figma `02a - Disconnect (confirm)` 3458:26832, opened by Disconnect on the Server page. */
export function DisconnectDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const { connection, disconnect } = useStore()
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-[520px]" showCloseButton={false}>
        <DialogHeader>
          <DialogTitle>Disconnect from {connection?.url}?</DialogTitle>
          <DialogDescription>Imported projects stay on this machine and keep working. They stop syncing until you connect again.</DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <DialogClose render={<Button variant="secondary" />}>Cancel</DialogClose>
          <Button
            variant="destructive"
            onClick={() => {
              disconnect()
              onOpenChange(false)
            }}
          >
            Disconnect
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

