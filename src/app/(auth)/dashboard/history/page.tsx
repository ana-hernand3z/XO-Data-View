'use client'
import { useState } from 'react'
import Calendar from 'react-calendar'
import 'react-calendar/dist/Calendar.css'
import PatientCard from '@/app/_components/PatientCard'
import styles from './page.module.css'

type CalendarValue = Date | null

interface PatientSummary {
    patient_id: string
    patient_name: string
    facility_id: string
    count: number
    files_appearing:number
}

export default function History() {
    const [selectedDate, setSelectedDate] = useState<CalendarValue>(null)
    const [patients, setPatients] = useState<PatientSummary[]>([])
    const [loading, setLoading] = useState(false)
    const [error, setError] = useState<string | null>(null)

    async function fetchHistory(date: Date) {
        setLoading(true)
        setError(null)
        setPatients([])

        const yyyy = date.getFullYear()
        const mm = String(date.getMonth() + 1).padStart(2, '0')
        const dd = String(date.getDate()).padStart(2, '0')

        try {
            const res = await fetch(`/api/external/history?date=${yyyy}-${mm}-${dd}`)
            const data = await res.json()
            if (!res.ok) throw new Error(data.error ?? 'Failed to fetch')
            console.log('[history] patients received:', data.patients)
            setPatients(data.patients)
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Unknown error')
        } finally {
            setLoading(false)
        }
    }

    function handleDateChange(value: unknown) {
        const date = value as Date
        setSelectedDate(date)
        fetchHistory(date)
    }

    console.log('[history] render — loading:', loading, 'patients:', patients.length, 'selectedDate:', selectedDate)

    return (
        <div className={styles.container}>
            <h2 className={styles.heading}>Sensor History</h2>
            <div className={styles.layout}>
                <div className={styles.calendarWrapper}>
                    <Calendar
                        onChange={handleDateChange}
                        value={selectedDate}
                        maxDate={new Date()}
                    />
                </div>
                <div className={styles.results}>
                    {!selectedDate && <p className={styles.empty}>Select a date to load patient data.</p>}
                    {loading && <p className={styles.loading}>Loading…</p>}
                    {error && <p className={styles.error}>{error}</p>}
                    {!loading && patients.length > 0 && (
                        <>
                            <p className={styles.count}>{patients.length} patient{patients.length !== 1 ? 's' : ''}</p>
                            <div className={styles.cardList}>
                                {patients.map(p => (
                                    <PatientCard key={p.patient_id} {...p} />
                                ))}
                            </div>
                        </>
                    )}
                    {!loading && selectedDate && patients.length === 0 && !error && (
                        <p className={styles.empty}>No records found for this date.</p>
                    )}
                </div>
            </div>
        </div>
    )
}
