import { Eye, EyeOff } from 'lucide-react'
import { useEffect, useState } from 'react'
import { FormField } from '@/components/form/fields'
import { Button } from '@/components/ui/button'
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Spinner } from '@/components/ui/spinner'
import { DEFAULT_CONNECTION, NO_SIGN_IN_CONNECTION } from '@/data/server'
import { useStore } from '@/state/store'

/**
 * Where the connect dialog is. `url`: typing the address. `signin`: waiting for the browser.
 * `token`: pasting an API token instead. `token-refused`: the server didn't accept the token.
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
 * there (the device sign-in from nebi#599). "Sign in with an API token instead" swaps to a token field,
 * like `nebi login --token` (Q5, changed in the 14 Dec review: the UI matches the CLI).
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

        {step === 'signin' && (
          <WaitingForBrowser
            key={attempt}
            host={host}
            code={CODES[attempt % CODES.length]}
            onOpenPage={() => window.setTimeout(signedIn, 1200)}
            onExpired={() => setStep('expired')}
            onUseToken={() => setStep('token')}
          />
        )}

        {(step === 'token' || step === 'token-refused') && (
          <TokenSignIn
            host={host}
            initialRefused={step === 'token-refused'}
            onSignedIn={signedIn}
            onUseBrowser={() => {
              setAttempt((n) => n + 1)
              setStep('signin')
            }}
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

/** Figma `02e - Sign in: waiting for the browser` 3399:26574. One column: the code, then a live countdown. */
function WaitingForBrowser({
  host,
  code,
  onOpenPage,
  onExpired,
  onUseToken,
}: {
  host: string
  code: string
  onOpenPage: () => void
  onExpired: () => void
  onUseToken: () => void
}) {
  const [left, setLeft] = useState(CODE_SECONDS)
  const [opening, setOpening] = useState(false)

  useEffect(() => {
    const t = window.setInterval(() => setLeft((s) => s - 1), 1000)
    return () => window.clearInterval(t)
  }, [])
  useEffect(() => {
    if (left <= 0) onExpired()
  }, [left, onExpired])

  const mmss = `${Math.floor(Math.max(left, 0) / 60)}:${String(Math.max(left, 0) % 60).padStart(2, '0')}`

  return (
    <div className="grid gap-4">
      <DialogHeader>
        <DialogTitle>Sign in to {host}</DialogTitle>
        <DialogDescription>Confirm this code on the sign-in page in your browser.</DialogDescription>
      </DialogHeader>
      <div className="flex items-center justify-center rounded-md bg-muted px-4 py-3">
        <span className="font-semibold text-2xl text-foreground tracking-[0.15em]" aria-label={`Code ${code.split('').join(' ')}`}>
          {code}
        </span>
      </div>
      <p className="flex items-center gap-2 text-muted-foreground text-sm" aria-live="off">
        <Spinner className="size-4" aria-hidden />
        Waiting for confirmation. The code expires in {mmss}.
      </p>
      <SwitchLink onClick={onUseToken}>Sign in with an API token instead</SwitchLink>
      <DialogFooter>
        <DialogClose render={<Button variant="secondary" />}>Cancel</DialogClose>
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
      </DialogFooter>
    </div>
  )
}

/** The quiet link that swaps between the browser sign-in and a token (Figma link text: foreground/primary). */
function SwitchLink({ onClick, children }: { onClick: () => void; children: React.ReactNode }) {
  return (
    <Button variant="link" size="sm" className="h-auto justify-self-start p-0 text-primary" onClick={onClick}>
      {children}
    </Button>
  )
}

const TOKEN_REFUSED = 'This token isn’t valid or has expired. Paste a new one.'
const SAMPLE_BAD_TOKEN = 'eyJhbGciOiJSUzI1NiJ9.expired.token'

/**
 * Figma `02e - Sign in with an API token` 3475:27790 and `… not accepted` 3475:27903. Same result as the
 * browser sign-in; the token is masked, with show/hide. A refused token stays in the field and nothing is saved.
 */
function TokenSignIn({
  host,
  initialRefused,
  onSignedIn,
  onUseBrowser,
}: {
  host: string
  initialRefused: boolean
  onSignedIn: () => void
  onUseBrowser: () => void
}) {
  const [token, setToken] = useState(initialRefused ? SAMPLE_BAD_TOKEN : '')
  const [shown, setShown] = useState(false)
  const [error, setError] = useState<string | null>(initialRefused ? TOKEN_REFUSED : null)
  const [busy, setBusy] = useState(false)

  const submit = (e: React.FormEvent) => {
    e.preventDefault()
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
        <DialogDescription>Paste an API token for this server.</DialogDescription>
      </DialogHeader>
      <FormField label="API token" description="From your organization’s sign-in provider. Tokens expire quickly." error={error}>
        <div className="relative">
          <Input
            type={shown ? 'text' : 'password'}
            value={token}
            onChange={(e) => {
              setToken(e.target.value)
              setError(null)
            }}
            placeholder="Paste your token"
            autoFocus
            autoComplete="off"
            spellCheck={false}
            aria-invalid={!!error}
            className="pr-10"
          />
          {/* While refused, the NDS Input shows its own warning icon in this spot (as in Figma 3475:27903). */}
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
      <SwitchLink onClick={onUseBrowser}>Sign in with the browser instead</SwitchLink>
      <DialogFooter>
        <DialogClose render={<Button variant="secondary" />}>Cancel</DialogClose>
        <Button render={<button type="submit" />} disabled={!token.trim()} loading={busy} loadingText="Signing in…">
          Sign in
        </Button>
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

