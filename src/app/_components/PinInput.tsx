'use client'
import { useRef, useState, useEffect, KeyboardEvent, ClipboardEvent } from 'react'
import { useRouter } from 'next/navigation'
import styles from './PinInput.module.css'
import { initiateCustomAuth, respondToChallenge } from '../actions/auth'

interface PinInputProps {
  userName: string
  email: string
  onClose: () => void
}

type Phase = 'loading' | 'PIN_VERIFY' | 'PIN_SETUP' | 'ACCOUNT_LOCKED' | 'submitting' | 'error'

export default function PinInput({ userName, email, onClose }: PinInputProps) {
  const router = useRouter()
  const [digits, setDigits] = useState<string[]>(Array(6).fill(''))
  const [session, setSession] = useState<string | null>(null)
  const [phase, setPhase] = useState<Phase>('loading')
  const [errorMsg, setErrorMsg] = useState('')
  const inputs = useRef<(HTMLInputElement | null)[]>([])

  // Step 1: initiate auth as soon as the modal opens
  useEffect(() => {
    initiateCustomAuth(email).then(data => {
      const ct = data.ChallengeParameters?.challenge_type
      if (ct === 'ACCOUNT_LOCKED') {
        setPhase('ACCOUNT_LOCKED')
        return
      }
      setSession(data.Session)
      setPhase(ct === 'PIN_SETUP' ? 'PIN_SETUP' : 'PIN_VERIFY')
    }).catch(() => {
      setPhase('error')
      setErrorMsg('Could not reach auth server.')
    })
  }, [email])

  // Step 3: respond to challenge once all 6 digits are in
  async function submitPin(pin: string) {
    if (!session) return
    setPhase('submitting')
    const result = await respondToChallenge(session, email, pin, phase === 'PIN_SETUP')
    if (result.success) {
      // Step 4: tokens stored by server action — navigate to app
      router.push('/dashboard')
    } else {
      setDigits(Array(6).fill(''))
      setPhase('error')
      setErrorMsg(result.error === 'NotAuthorizedException' ? 'Incorrect PIN. Try again.' : 'Something went wrong.')
      setTimeout(() => {
        setPhase(session ? 'PIN_VERIFY' : 'PIN_VERIFY')
        inputs.current[0]?.focus()
      }, 1600)
    }
  }

  // Step 2: user types digits
  function handleChange(index: number, value: string) {
    if (!/^\d?$/.test(value)) return
    const next = [...digits]
    next[index] = value
    setDigits(next)
    if (value && index < 5) inputs.current[index + 1]?.focus()
    if (next.every(d => d !== '')) submitPin(next.join(''))
  }

  function handleKeyDown(index: number, e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'Backspace' && !digits[index] && index > 0) {
      inputs.current[index - 1]?.focus()
    }
  }

  function handlePaste(e: ClipboardEvent<HTMLInputElement>) {
    e.preventDefault()
    const pasted = e.clipboardData.getData('text').replace(/\D/g, '').slice(0, 6)
    if (!pasted) return
    const next = Array(6).fill('')
    pasted.split('').forEach((ch, i) => { next[i] = ch })
    setDigits(next)
    const focusIndex = Math.min(pasted.length, 5)
    inputs.current[focusIndex]?.focus()
    if (pasted.length === 6) submitPin(pasted)
  }

  const initials = userName.split(' ').map(w => w[0]).join('').slice(0, 2).toUpperCase()
  const inputsDisabled = phase === 'loading' || phase === 'submitting' || phase === 'ACCOUNT_LOCKED' || phase === 'error'

  const subtitle: Record<Phase, string> = {
    loading:        'Preparing…',
    PIN_VERIFY:     'Enter your 6-digit PIN',
    PIN_SETUP:      'Create a new 6-digit PIN',
    ACCOUNT_LOCKED: 'Account locked',
    submitting:     'Verifying…',
    error:          errorMsg,
  }

  return (
    <div className={styles.overlay} onClick={onClose}>
      <div className={styles.modal} onClick={e => e.stopPropagation()}>

        <div className={styles.avatar}>{initials}</div>

        <div className={styles.header}>
          {phase === 'ACCOUNT_LOCKED' ? (
            <svg className={`${styles.lockIcon} ${styles.lockIconLocked}`} viewBox="0 0 24 24" fill="none" aria-hidden>
              <rect x="5" y="11" width="14" height="10" rx="2" stroke="currentColor" strokeWidth="1.8"/>
              <path d="M8 11V7a4 4 0 0 1 8 0v4" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"/>
              <circle cx="12" cy="16" r="1.2" fill="currentColor"/>
            </svg>
          ) : (
            <svg className={styles.lockIcon} viewBox="0 0 24 24" fill="none" aria-hidden>
              <rect x="5" y="11" width="14" height="10" rx="2" stroke="currentColor" strokeWidth="1.8"/>
              <path d="M8 11V7a4 4 0 0 1 8 0v4" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"/>
              <circle cx="12" cy="16" r="1.2" fill="currentColor"/>
            </svg>
          )}
          <span className={styles.title}>{userName}</span>
          <p className={`${styles.subtitle} ${phase === 'error' || phase === 'ACCOUNT_LOCKED' ? styles.subtitleError : ''}`}>
            {subtitle[phase]}
          </p>
        </div>

        <div className={styles.dots}>
          {digits.map((d, i) => (
            <span key={i} className={`${styles.dot} ${d ? styles.dotFilled : ''} ${phase === 'error' ? styles.dotError : ''}`} />
          ))}
        </div>

        {phase !== 'ACCOUNT_LOCKED' && (
          <div className={styles.digits}>
            {digits.map((d, i) => (
              <input
                key={i}
                ref={el => { inputs.current[i] = el }}
                className={`${styles.digit} ${phase === 'error' ? styles.digitError : ''}`}
                type="text"
                inputMode="numeric"
                maxLength={1}
                value={d}
                disabled={inputsDisabled}
                autoFocus={i === 0}
                onChange={e => handleChange(i, e.target.value)}
                onKeyDown={e => handleKeyDown(i, e)}
                onPaste={handlePaste}
              />
            ))}
          </div>
        )}

        <button className={styles.cancel} onClick={onClose}>Cancel</button>
      </div>
    </div>
  )
}
